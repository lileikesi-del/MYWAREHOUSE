"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DEFAULT_TEMPLATE_ID } from "@/lib/templates";
import { Music, VolumeX } from "lucide-react";
import { ChristmasCard3D, type CardHandle } from "@/components/ChristmasCard3D";
import { EnvelopeScene } from "@/components/envelope/EnvelopeScene";
import { CARD_ASSETS } from "@/lib/cardAssets";
import { track } from "@/lib/analytics/track";
import { lettersApi } from "@/lib/client/lettersApi";
import { hideChristmasLoading } from "@/lib/loadingVeil";
import { slotAt } from "@/lib/card/slots";
import type { CardElement, PublicLetter } from "@/lib/letter/model";
import { NO_EGG_TAPS, registerEggTap, type EggTapState } from "@/lib/letter/egg";
import { eggSongStartMs } from "@/lib/letter/eggTimeline";
import { shouldRecordOpening, viewerStage } from "@/lib/letter/viewer";
import { useLetterMusic } from "./useLetterMusic";
import { MailboxStage } from "./MailboxStage";
import { LetterBackdrop } from "./LetterBackdrop";
import { EggCrack } from "./EggCrack";
import { EggDissolve } from "./EggDissolve";
import { EggPhotoCard } from "./EggPhotoCard";

/** How far the hidden surprise has come: idle → name dissolving → cracks drawing → whole crack. */
type EggPhase = "idle" | "dissolving" | "cracking" | "ready";

/** Longest wait we arm a timer for; beyond it the page simply asks on reload. */
const MAX_TIMER_MS = 24 * 3600_000;

function deliverLabelFor(deliverAt: string): string {
  const d = new Date(deliverAt);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

/** The recipient's page (spec §5): envelope in transit → break the seal → the card. */
export function LetterViewer({ id }: { id: string }) {
  const [letter, setLetter] = useState<PublicLetter | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [broken, setBroken] = useState(false);
  /** The seal was broken on this visit: the envelope stays over the card until it has drawn. */
  const [brokeHere, setBrokeHere] = useState(false);
  const [now, setNow] = useState(() => new Date());
  // The card arrives shut, exactly as it left the envelope (envelope spec §5); the recipient opens it.
  const [open, setOpen] = useState(false);
  /** The card has drawn itself under the envelope: the envelope can go. */
  const [cardReady, setCardReady] = useState(false);
  /**
   * The recipient's mailbox step before the envelope: waiting (mailbox up, real
   * envelope hidden underneath) → revealing (mailbox fading, envelope fading in)
   * → done. Only for a freshly delivered, not-yet-opened letter.
   */
  const [mailbox, setMailbox] = useState<"waiting" | "revealing" | "done">("waiting");
  const cardRef = useRef<CardHandle | null>(null);
  /** Easter egg: five quick taps on the sender's name landed; the name begins to dissolve. */
  const [eggPhase, setEggPhase] = useState<EggPhase>("idle");
  const cracked = eggPhase !== "idle";
  /** Easter egg: the crack was clicked; the prepared photo is out. */
  const [eggPhotoOpen, setEggPhotoOpen] = useState(false);
  const [eggPlaying, setEggPlaying] = useState(false);
  const eggAudio = useRef<HTMLAudioElement | null>(null);
  const eggTaps = useRef<EggTapState>(NO_EGG_TAPS);
  /** When the crack appeared: the tap that opened it must not immediately click it. */
  const crackedAt = useRef(0);
  /** The quiet wait between the photo settling and the second song starting. */
  const eggSongTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const music = useLetterMusic(letter?.content?.audioUrl);

  const clearEggSongTimer = useCallback(() => {
    if (eggSongTimer.current !== null) {
      clearTimeout(eggSongTimer.current);
      eggSongTimer.current = null;
    }
  }, []);

  // Leaving the page must not leave a song queued.
  useEffect(() => clearEggSongTimer, [clearEggSongTimer]);

  // Another letter starts with its secret still tucked away.
  useEffect(() => {
    clearEggSongTimer();
    setEggPhase("idle");
    setEggPhotoOpen(false);
    setEggPlaying(false);
    eggTaps.current = NO_EGG_TAPS;
    crackedAt.current = 0;
    cardRef.current?.fadeSlot("signature", 1);
  }, [id, clearEggSongTimer]);

  const playEggAudio = useCallback(() => {
    const el = eggAudio.current;
    if (!el) return;
    el.play()
      .then(() => setEggPlaying(true))
      .catch(() => setEggPlaying(false));
  }, []);

  const openEggPhoto = useCallback(() => {
    // On touch screens the fifth tap also fires a synthesized click; if the
    // crack just appeared under that finger, let the reader see it first.
    if (performance.now() - crackedAt.current < 500) return;
    setEggPhotoOpen(true);
    clearEggSongTimer();
    const el = eggAudio.current;
    if (!el) return;
    // Browsers only let sound begin inside a tap: prime the element silently
    // now so the song can start by itself once the photo has been admired.
    el.volume = 0;
    el.play()
      .then(() => {
        el.pause();
        try {
          el.currentTime = 0;
        } catch {
          /* not seekable yet */
        }
      })
      .catch(() => undefined)
      .finally(() => {
        el.volume = 1;
      });
    const reducedMotion =
      typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    eggSongTimer.current = setTimeout(() => {
      eggSongTimer.current = null;
      playEggAudio();
    }, eggSongStartMs(reducedMotion));
  }, [clearEggSongTimer, playEggAudio]);

  /** Put the photo away before the song was due: nothing starts later. */
  const closeEggPhoto = useCallback(() => {
    clearEggSongTimer();
    setEggPhotoOpen(false);
  }, [clearEggSongTimer]);

  const toggleEggMusic = useCallback(() => {
    const el = eggAudio.current;
    if (!el) return;
    clearEggSongTimer();
    if (!el.paused) {
      el.pause();
      setEggPlaying(false);
      return;
    }
    playEggAudio();
  }, [clearEggSongTimer, playEggAudio]);

  const load = useCallback(() => {
    lettersApi
      .getLetter(id)
      .then((l) => {
        setLetter(l);
        setNow(new Date());
        // A letter already opened in an earlier visit goes straight to the card.
        if (l.status === "opened") setBroken(true);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "这封信打不开"));
  }, [id]);
  useEffect(load, [load]);

  const stage = letter ? viewerStage(letter, now, broken) : null;

  // Arrives while the page is open: wake up at delivery time and fetch the content.
  useEffect(() => {
    if (!letter || stage !== "transit") return;
    const wait = new Date(letter.deliverAt).getTime() - Date.now();
    if (wait > MAX_TIMER_MS) return;
    const t = setTimeout(() => setNow(new Date()), Math.max(0, wait) + 500);
    return () => clearTimeout(t);
  }, [letter, stage]);
  useEffect(() => {
    if (stage === "refetch") load();
  }, [stage, load]);

  const onOpened = () => {
    setBroken(true);
    setBrokeHere(true);
    if (shouldRecordOpening(window.sessionStorage, id)) {
      lettersApi.markOpened(id).catch(() => undefined); // best effort: the card is already showing
      track("letter_opened");
    }
  };

  if (error) return <Notice title="这封信找不到了" body={error} />;
  if (!letter || !stage || stage === "refetch") return <Notice title="" body="正在取信…" />;
  if (stage === "recalled") return <Notice title="这封信被寄件人收回了" body="也许他们想再写得好一点。" />;

  const content = letter.content;
  /** The easter egg travels only when both the photo and its second song are there. */
  const egg = content?.egg && content.egg.photoSrc && content.egg.audioUrl ? content.egg : null;
  /** The signature line the egg hides under (its slot text carries the font and ink). */
  const sigEl = content?.elements.find(
    (e): e is Extract<CardElement, { kind: "text" }> => e.kind === "text" && e.slot === "signature",
  );
  // Freshly delivered: the recipient first takes the letter out of the mailbox.
  // (Transit already has its own envelope; an earlier visit goes to the card.)
  const mailboxUp = stage === "sealed" && mailbox !== "done";
  const envelopeHidden = mailboxUp && mailbox === "waiting";
  // Once the egg is cracked the letter's own song is off for good; the top-right
  // button then controls the egg's second song.
  const eggActive = cracked && egg !== null;
  const showMusic = Boolean(content?.audioUrl || eggActive);
  const musicOn = eggActive ? eggPlaying : music.playing;
  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-[#fbfaf9] select-none">
      {/* The envelope: until the seal is broken, and right after breaking it until the
          card underneath has drawn. A letter opened on an earlier visit goes straight to
          the card (the loading veil covers its first moment), with no envelope first.
          While the mailbox is up, the envelope mounts unseen underneath so its first
          frame is ready when the mailbox fades. */}
      {(stage !== "card" || !content || (brokeHere && !cardReady)) && (
        <div
          className={`absolute inset-0 z-10 ${envelopeHidden ? "opacity-0" : "opacity-100"}`}
        >
          <EnvelopeScene
            mode={stage === "transit" ? "transit" : "open"}
            envelopeColor={letter.envelopeColor}
            seal={letter.seal}
            coverSrc={CARD_ASSETS[content?.templateId ?? DEFAULT_TEMPLATE_ID].coverSrc}
            paper={content?.paper}
            deliverLabel={stage === "transit" ? deliverLabelFor(letter.deliverAt) : null}
            // The tap that breaks the seal is the gesture that may start the music.
            onBreak={music.start}
            onOpened={onOpened}
            // The recipient meets the envelope first: it, not the card, lifts the loading veil.
            onFirstFrame={hideChristmasLoading}
          />
        </div>
      )}
      {mailboxUp && (
        <MailboxStage
          recipientName={letter.recipientName}
          onReveal={() => setMailbox("revealing")}
          onDone={() => setMailbox("done")}
        />
      )}
      {stage === "card" && content && (
        // Behind the card (the WebGL sweep is opaque): a wash of the card's own
        // template colour, paper vignette and sparse snow/gold dust, blooming
        // in as soon as the card has drawn its first frame.
        <LetterBackdrop templateId={content.templateId} on={cardReady} />
      )}
      {stage === "card" && content && (
        <>
          <ChristmasCard3D
            templateId={content.templateId}
            message=""
            signature=""
            isOpen={open}
            isPaused={false}
            flyIn={false}
            elements={content.elements}
            customStickers={content.customStickers}
            paper={content.paper}
            handleRef={cardRef}
            onToggleOpen={() => setOpen((v) => !v)}
            onCardTap={
              egg
                ? (at: { clientX: number; clientY: number }): boolean => {
                    if (!open) return false;
                    const pick = cardRef.current?.pick(at.clientX, at.clientY);
                    if (!pick || slotAt(pick.face, pick.x, pick.y) !== "signature") return false;
                    // A tap on the name counts toward the secret and never closes the card.
                    if (cracked) return true;
                    const r = registerEggTap(eggTaps.current, performance.now());
                    eggTaps.current = r.state;
                    if (r.triggered) {
                      crackedAt.current = performance.now();
                      setEggPhase("dissolving");
                      music.halt();
                    }
                    return true;
                  }
                : undefined
            }
            onFirstFrame={() => {
              setCardReady(true);
              hideChristmasLoading();
              // A letter opened on an earlier visit: try now; if the browser
              // wants a gesture first, the first touch starts it.
              if (!brokeHere) music.start();
            }}
          />
          {showMusic && (
            <button
              type="button"
              aria-label={musicOn ? (eggActive ? "关闭彩蛋音乐" : "关闭音乐") : "播放音乐"}
              aria-pressed={musicOn}
              onClick={eggActive ? toggleEggMusic : music.toggle}
              className="absolute right-4 top-4 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-white/85 text-stone-700 shadow-sm ring-1 ring-stone-200/70 backdrop-blur transition hover:bg-white"
            >
              {musicOn ? <Music className="h-[18px] w-[18px]" /> : <VolumeX className="h-[18px] w-[18px] text-stone-400" />}
            </button>
          )}
          {egg && sigEl && eggPhase === "dissolving" && (
            <EggDissolve
              card={cardRef}
              text={sigEl.text}
              font={sigEl.font}
              ink={sigEl.ink}
              open={open}
              onDone={() => setEggPhase((p) => (p === "dissolving" ? "cracking" : p))}
            />
          )}
          {egg && (eggPhase === "cracking" || eggPhase === "ready") && (
            <EggCrack
              card={cardRef}
              visible={open && !eggPhotoOpen}
              ready={eggPhase === "ready"}
              onRevealed={() => setEggPhase((p) => (p === "cracking" ? "ready" : p))}
              onOpen={openEggPhoto}
            />
          )}
        </>
      )}
      {egg && eggPhotoOpen && <EggPhotoCard photoSrc={egg.photoSrc} onClose={closeEggPhoto} />}
      {content?.audioUrl && <audio ref={music.audio} src={content.audioUrl} loop preload="auto" />}
      {egg && <audio ref={eggAudio} src={egg.audioUrl} loop preload="auto" />}
    </main>
  );
}

function Notice({ title, body }: { title: string; body: string }) {
  // No 3D scene here to lift the loading veil, so the notice does it.
  useEffect(() => hideChristmasLoading(), []);
  return (
    <main className="flex h-dvh items-center justify-center bg-[#fbfaf9] px-6 text-center">
      <div>
        {title && <h1 className="text-base font-semibold text-stone-900">{title}</h1>}
        <p className="mt-1 text-sm text-stone-500">{body}</p>
      </div>
    </main>
  );
}
