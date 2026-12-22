"use client";

// 링구아(lingua.routenew50.workers.dev)에서 보낸 단어 받기
// 단어는 각자 휴대폰에만 저장한다(서버 안 씀). 두 앱은 주소가 달라서 저장 칸을 같이 못 쓰므로,
// 링구아가 단어를 주소 뒤(#words=...)에 담아 이 앱을 열거나, 그 링크를 복사해 붙여넣는다.
// 받아도 링구아 쪽 단어는 그대로 남는다(복사).

import type { Flashcard } from "../types";
import { addCardToDailySet, loadAllCards, saveAllCards } from "./storage";
import { getTodayDate } from "./utils";

const MARK = "#words=";

type Row = { id: string; word: string; meaning: string; example: string; lang: string };

// 언어 표시가 없는 예전 단어는 글자 모양으로 짐작
function guessLang(word: string): string {
  if (/[一-鿿]/.test(word)) return "zh";
  if (/[àâæçéèêëîïôœùûüÿ]/i.test(word)) return "fr";
  return "en";
}

/** 링크(또는 주소)에 담긴 단어를 꺼낸다. 단어가 없는 글이면 null */
function readRows(text: string): Row[] | null {
  const at = text.indexOf(MARK);
  if (at < 0) return null;
  try {
    const b64 = text.slice(at + MARK.length).trim().replace(/-/g, "+").replace(/_/g, "/");
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const data: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!Array.isArray(data)) return null;
    return data.filter(Array.isArray).map((r) => {
      const [id, word, meaning, example, lang] = r.map((v: unknown) => String(v ?? "").trim());
      return { id, word: word || "", meaning: meaning || "", example: example || "", lang: lang || "" };
    });
  } catch {
    return null;
  }
}

/** 주소에 단어가 담겨 왔으면 그 글을 돌려주고 주소창에서 지운다 (새로고침 때 또 안 읽게) */
export function takeWordsFromAddress(): string {
  const hash = window.location.hash;
  if (!hash.startsWith(MARK)) return "";
  window.history.replaceState(null, "", window.location.pathname + window.location.search);
  return hash;
}

/** 링구아가 보낸 단어를 카드로 넣고, 넣은 개수를 돌려준다 */
export function importLinguaWords(text: string): { added: number; skipped: number } {
  const rows = readRows(text);
  if (!rows) throw new Error("링크를 읽지 못했어요. 링구아에서 다시 복사해 주세요");

  const all = loadAllCards();
  const ids = new Set(all.map((c) => c.id));
  const date = getTodayDate(); // 받은 날(오늘) 세트에 넣어서 "오늘의 Rata"에서 바로 보이게
  const fresh: Flashcard[] = [];
  let skipped = 0;

  for (const r of rows) {
    const lang = r.lang || guessLang(r.word);
    if (!r.word || (lang !== "en" && lang !== "fr" && lang !== "zh")) {
      skipped++; // 일본어 등 단어장에 칸이 없는 언어
      continue;
    }
    const same = (c: Flashcard) => (c[lang] || "").trim().toLowerCase() === r.word.toLowerCase();
    const id = `lingua-${r.id}`;
    if (ids.has(id) || all.some(same)) {
      skipped++;
      continue;
    }

    const card: Flashcard = {
      id,
      en: "", fr: "", zh: "", hanja: "",
      enMeaning: "", frMeaning: "", zhMeaning: "", hanjaMeaning: "",
      pronunciation: "", frPronunciation: "", zhPronunciation: "", hanjaPronunciation: "",
      example: "", exampleFr: "", exampleZh: "",
      flipCount: 0,
      createdAt: date,
    };
    if (lang === "en") { card.en = r.word; card.enMeaning = r.meaning; card.example = r.example; }
    if (lang === "fr") { card.fr = r.word; card.frMeaning = r.meaning; card.exampleFr = r.example; }
    if (lang === "zh") { card.zh = r.word; card.zhMeaning = r.meaning; card.exampleZh = r.example; }

    all.unshift(card);
    ids.add(id);
    fresh.push(card);
  }

  if (fresh.length) {
    saveAllCards(all);
    fresh.forEach((card) => addCardToDailySet(date, card));
  }
  return { added: fresh.length, skipped };
}
