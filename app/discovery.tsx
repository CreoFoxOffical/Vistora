import { PhotoSearch } from "./photo-search";
import { useEffect, useRef, useState } from "react";
import { ArrowUpLeft, Clock3, Mic, Search, X, ZoomIn, ZoomOut } from "lucide-react";

type Item = {
  name: string;
  description: string;
  category: string;
  brand: string;
  colour: string;
  kind: string;
  specifications: string;
  option: string;
  price: number;
  stock: number;
  reviews: number;
  restricted?: boolean;
};

const aliases: Record<string, string> = {
  earphones: "headphones",
  headphones: "headphones",
  headset: "headphones",
  headsets: "headphones",
  headphone: "headphones",
  trainers: "sneakers",
  sneaker: "sneakers",
  shoes: "sneakers",
  shoe: "sneakers",
  rucksack: "backpack",
  bags: "backpack",
  bag: "backpack",
  smartwatch: "watch",
  watches: "watch",
  lighting: "lamp",
  lamps: "lamp",
};

function words(value: string) {
  return (value.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).map(
    (word) => Object.hasOwn(aliases, word) ? aliases[word] : word,
  );
}

// Accept one missing, extra, swapped or mistyped letter on longer words.
function near(a: string, b: string) {
  if (a.length < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length) {
    return a.length > b.length
      ? a.slice(i + 1) === b.slice(i)
      : b.slice(i + 1) === a.slice(i);
  }
  return a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && b[i] === a[i + 1] && a.slice(i + 2) === b.slice(i + 2));
}

export function searchCatalog(query: string) {
  let min = 0;
  let max = Infinity;
  const cleaned = query.toLowerCase().replace(
    /\b(under|below|less than|up to|above|over|at least)\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d+)?)(k)?\b/g,
    (_, op, amount, k) => {
      const n = Number(amount.replaceAll(",", "")) * (k ? 1000 : 1);
      if (op === "above" || op === "over") min = Math.max(min, n + 1);
      else if (op === "at least") min = Math.max(min, n);
      else max = Math.min(max, op === "up to" ? n : n - 1);
      return " ";
    },
  );
  const terms = words(cleaned).filter((t) => !["show", "me", "find", "for", "with", "and", "a", "the"].includes(t));
  return (item: Item) => {
    if (item.restricted || item.price < min || item.price > max) return -1;
    if (!terms.length) return min || max !== Infinity ? 0 : -1;
    const name = words(item.name);
    const title = [...name, ...words([item.category, item.brand, item.kind, item.colour, item.option].join(" "))];
    const details = words(item.description + " " + item.specifications);
    let score = 0;
    for (const term of terms) {
      if (name.includes(term)) score += 8;
      else if (title.some((word) => word.includes(term))) score += 5;
      else if (term.length >= 3 && details.some((word) => word.includes(term))) score += 3;
      else if (title.some((word) => near(term, word))) score++;
      else return -1;
    }
    return score;
  };
}

type Voice = {
  start(): void;
  abort(): void;
  lang: string;
  onresult: (e: { results: { transcript: string }[][] }) => void;
  onerror: () => void;
  onend: () => void;
};

export function SearchBox({query, setQuery, items, submit, imageFor, choosePhotos}: {
  imageFor: (id:number) => string;
  choosePhotos: (ids:number[]) => void;
  query: string;
  setQuery: (value: string) => void;
  items: Item[];
  submit: () => void;
}) {
  const [show, setShow] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const [index, setIndex] = useState(-1);
  const [message, setMessage] = useState("");
  const [voice, setVoice] = useState(false);
  const mic = useRef<Voice | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const key = "marketplace-recent-queries";
  const speech = typeof window === "undefined" ? undefined :
    (window as Window & { webkitSpeechRecognition?: new () => Voice; SpeechRecognition?: new () => Voice });
  const Recorder = speech?.SpeechRecognition ?? speech?.webkitSpeechRecognition;
  useEffect(() => {
    setVoice(!!Recorder);
    try {
      const saved = JSON.parse(localStorage.getItem(key) || "[]");
      if (Array.isArray(saved)) setRecent(saved.filter((q) => typeof q === "string").slice(0, 5));
    } catch {}
    return () => mic.current?.abort();
  }, [Recorder]);
  const rank = searchCatalog(query);
  const popular = items.filter((p) => !p.restricted && p.stock > 0)
    .sort((a,b) => b.reviews - a.reviews);
  const suggestions = query.trim()
    ? [...new Set(items.map((p) => ({ name: p.name, score: rank(p) }))
        .filter((p) => p.score >= 0)
        .sort((a,b) => b.score - a.score).map((p) => p.name))].slice(0,5)
    : [...new Set([...recent, ...popular.map((p) => p.name)])].slice(0,5);
  const expanded = show && suggestions.length > 0;
  function remember(values: string[]) {
    setRecent(values);
    try { localStorage.setItem(key, JSON.stringify(values)); } catch {}
  }
  function choose(value: string) {
    const q = value.trim().slice(0,120);
    if (q) remember([q, ...recent.filter((v) => v !== q)].slice(0,5));
    setQuery(q);
    setShow(false);
    setIndex(-1);
    input.current?.blur();
    submit();
  }
  return (
    <form className="catalog-search"
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setShow(false); }}
      onSubmit={(e) => { e.preventDefault(); choose(expanded && index >= 0 ? suggestions[index] ?? query : query); }}
    >
      <button aria-label="Submit search" type="submit"><Search size={21}/></button>
      <input
        ref={input}
        role="combobox"
        aria-label="Search products"
        aria-autocomplete="list"
        aria-controls="catalog-options"
        aria-expanded={expanded}
        aria-activedescendant={expanded && suggestions[index] ? "suggestion-" + index : undefined}
        maxLength={120}
        autoComplete="off"
        placeholder="Search products or try headphones under ₹5,000"
        value={query}
        onFocus={() => {setShow(true);setIndex(-1);}}
        onChange={(e) => {setIndex(-1);setShow(true);setQuery(e.target.value);}}
        onKeyDown={(e) => {
          if (e.key === "Escape") {setShow(false);setIndex(-1);}
          if (["ArrowUp","ArrowDown"].includes(e.key) && suggestions.length) {
            e.preventDefault();
            setShow(true);
            setIndex(e.key === "ArrowDown" ? (index + 1) % suggestions.length :
              index <= 0 ? suggestions.length - 1 : index - 1);
          }
        }}
      />
      {query && <button type="button" aria-label="Clear search" onClick={() => choose("")}><X size={18}/></button>}
      <PhotoSearch
        catalog={items.flatMap((item,id) => item.restricted ? [] : [{id,url:imageFor(id)}])}
        choose={(ids) => {setShow(false);choosePhotos(ids);}}
      />
      {voice && Recorder && <button type="button" aria-label="Voice search" onClick={() => {
        if (mic.current) {mic.current.abort(); return;}
        const recognition = new Recorder();
        mic.current = recognition;
        recognition.lang = "en-IN";
        recognition.onresult = (event) => choose(event.results[0][0].transcript);
        recognition.onerror = () => setMessage("Voice search unavailable. Type your search.");
        recognition.onend = () => {mic.current = null; setMessage((v) => v === "Listening…" ? "" : v);};
        try {setMessage("Listening…");recognition.start();}
        catch {mic.current = null; setMessage("Voice search unavailable. Type your search.");}
      }}><Mic size={18}/></button>}
      {message && <small role="status" className="absolute left-4 top-full bg-white p-2">{message}</small>}
      {expanded && <div className="catalog-menu" onMouseDown={(e) => e.preventDefault()}>
        {!query.trim() && recent.length > 0 && <button type="button" className="text-xs text-blue-700" onClick={() => remember([])}>Clear recent searches</button>}
        <ul id="catalog-options" role="listbox" aria-label="Search suggestions">
          {suggestions.map((value,i) => (
            <li key={value} role="option" id={"suggestion-"+i} aria-selected={index===i}
              onClick={() => choose(value)}>
              {!query.trim() && recent.includes(value) ? <Clock3 size={16}/> : <Search size={16}/>}
              <span className="min-w-0 truncate">{value}</span>
              <ArrowUpLeft size={16} className="ml-auto"/>
            </li>
          ))}
        </ul>
      </div>}
    </form>
  );
}

export function ProductImage({src, name}: {src:string; name:string}) {
  const [zoom,setZoom] = useState(false);
  return (
    <button type="button" className="photo-zoom" aria-label={zoom ? "Reset image zoom" : "Zoom product image"}
      aria-pressed={zoom} onClick={() => setZoom(!zoom)}
      onPointerMove={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty("--focus", ((e.clientX-box.left)/box.width)*100+"% "+((e.clientY-box.top)/box.height)*100+"%");
      }}>
      <img alt={name} src={src}/>
      {zoom ? <ZoomOut size={20}/> : <ZoomIn size={20}/>}
    </button>
  );
}
