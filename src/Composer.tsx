import { Choice } from './design/Choice';
import { Mic, Square } from 'lucide-react';
import { useEffect, useState, useLayoutEffect, useRef, type ComponentProps } from 'react';
import { useApp } from './App';
export function Prompt({ ref: external, ...props }: ComponentProps<'textarea'>) {
  const local = useRef<HTMLTextAreaElement>(null);
  const ref = external && typeof external !== 'function' ? external : local;
  // Measure only on text or width changes. Native field sizing avoids synchronous layout in supporting browsers.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (CSS.supports('field-sizing', 'content')) return;
    let width = el.clientWidth;
    const fit = () => {
      el.style.height = 'auto';
      el.style.height = el.scrollHeight + 'px';
    };
    const observer = new ResizeObserver(() => {
      if (width !== el.clientWidth) {
        width = el.clientWidth;
        fit();
      }
    });
    fit();
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, [ref]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && !CSS.supports('field-sizing', 'content')) {
      el.style.height = 'auto';
      el.style.height = el.scrollHeight + 'px';
    }
  }, [props.value, ref]);
  return (
    <>
      <span className="prompt-frame" aria-hidden="true" />
      <textarea ref={ref} rows={1} {...props} />
    </>
  );
}
export function ModelChoice({ value, change }: { value: string; change: (s: string) => void }) {
  const { config, user } = useApp();
  const enabled = new Set<string>(config.models.map((model: { id: string }) => model.id));
  const isFree = !['starter', 'studio', 'pro'].includes(user.plan);
  const catalog = (config.modelCatalog ?? []) as { id: string; name: string; available: boolean }[];
  const defaults = [
    { id: 'luna', name: 'GPT-6 Luna', hint: 'Fast, efficient everyday work' },
    { id: 'sol', name: 'GPT-6.2 Sol', hint: 'Balanced reasoning and coding' },
    { id: 'astra', name: 'GPT-6.3 Astra', hint: 'Complex reasoning and demanding tasks' },
  ];
  const selected = isFree ? 'free' : defaults.some((item) => item.id === value) ? value : 'auto';
  useEffect(() => {
    if (selected !== value) change(selected);
  }, [selected, value, change]);

  const options: [string, string, string?, boolean?][] = isFree
    ? [
        [
          'free',
          'Free',
          enabled.has('free') ? 'Included with your Free plan' : 'Currently unavailable',
          !enabled.has('free'),
        ],
      ]
    : [
        ['auto', 'Auto', 'Choose the model for your request', enabled.size === 0],
        ...defaults.map((item): [string, string, string, boolean] => {
          const model = catalog.find((entry) => entry.id === item.id);
          const available = model?.available ?? enabled.has(item.id);
          return [
            item.id,
            model?.name || item.name,
            available ? item.hint : 'Currently unavailable',
            !available,
          ];
        }),
      ];
  return (
    <Choice
      label="Model"
      value={selected}
      change={change}
      options={options}
      menuClass="model-choice-list"
    />
  );
}

type VoiceInput = {
  start(): void;
  abort(): void;
  onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: (event: { error: string }) => void;
  onend: () => void;
};
export function Dictation({
  append,
  disabled,
}: {
  append: (s: string) => void;
  disabled: boolean;
}) {
  const voice = useRef<VoiceInput | null>(null);
  const [listening, setListening] = useState(false);
  const { notify } = useApp();
  const browser = window as Window & {
    SpeechRecognition?: new () => VoiceInput;
    webkitSpeechRecognition?: new () => VoiceInput;
  };
  const Speech = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
  useEffect(
    () => () => {
      const last = voice.current;
      voice.current = null;
      last?.abort();
    },
    [disabled],
  );
  useEffect(() => {
    if (disabled) setListening(false);
  }, [disabled]);
  if (!Speech || !window.isSecureContext) return null;
  function toggle() {
    if (voice.current) {
      voice.current.abort();
      return;
    }
    if (!Speech) return;
    const speech = new Speech();
    const finish = () => {
      if (voice.current === speech) {
        voice.current = null;
        setListening(false);
      }
    };
    speech.onend = finish;
    speech.onresult = (e) => {
      if (voice.current === speech) append(e.results[0][0].transcript);
    };
    speech.onerror = (e) => {
      if (voice.current === speech && e.error !== 'aborted')
        notify(
          e.error === 'not-allowed'
            ? 'Allow microphone access to dictate.'
            : 'Could not transcribe audio. Try again or type your message.',
        );
      finish();
    };
    try {
      voice.current = speech;
      speech.start();
      setListening(true);
    } catch {
      finish();
      notify('Dictation is unavailable in this browser.');
    }
  }
  return (
    <button
      type="button"
      disabled={disabled}
      className="dictate"
      title={listening ? 'Cancel dictation' : 'Dictate with browser speech recognition'}
      aria-label={listening ? 'Cancel dictation' : 'Dictate'}
      aria-pressed={listening}
      onClick={toggle}
    >
      {listening ? <Square fill="currentColor" /> : <Mic />}
    </button>
  );
}
