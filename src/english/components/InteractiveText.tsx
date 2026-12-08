import React, { memo, useMemo } from 'react';

export interface WordClickPayload {
  word: string;
  displayWord: string;
  wordIndex: number;
  sentence: string;
  sectionId: string;
  sectionLabel: string;
  paragraphIndex: number;
  paragraphTranslation: string;
  rect: DOMRect;
}

export interface SentenceClickPayload {
  sentence: string;
  sectionId: string;
  sectionLabel: string;
  paragraphIndex: number;
  paragraphTranslation: string;
}

interface InteractiveTextProps {
  text: string;
  mode: 'word' | 'sentence';
  sectionId: string;
  sectionLabel: string;
  paragraphIndex: number;
  paragraphTranslation?: string;
  savedVocabSet: Set<string>;
  savedSentenceSet: Set<string>;
  activeLookupWord?: string | null;
  onWordClick: (payload: WordClickPayload) => void;
  onSentenceClick: (payload: SentenceClickPayload) => void;
  // Optional Cloze props
  clozeAnswers?: Record<string, string>;
  clozeOptionMap?: Record<number, Record<string, string>>;
  clozeGraded?: Record<number, { isCorrect: boolean; correctAnswer: string }>;
  onBlankClick?: (qNum: number) => void;
  disableSentenceBookmark?: boolean;
}

/**
 * Split an English exam paragraph into clean sentences without breaking abbreviations
 * like Mr., Mrs., Dr., Prof., U.S., U.K., No., Para., e.g., i.e., St., vs., or decimals.
 */
export function splitIntoSentences(raw: string): string[] {
  const abbrs = /\b(Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc|No|Fig|Para|al|Jan|Feb|Mar|Apr|Aug|Sept|Oct|Nov|Dec|U\.S|U\.K|e\.g|i\.e)\.$/i;
  const sentences: string[] = [];
  let buf = '';
  let i = 0;

  while (i < raw.length) {
    const ch = raw[i];
    buf += ch;

    if (ch === '.' || ch === '?' || ch === '!') {
      while (i + 1 < raw.length && /["”’)\]]/.test(raw[i + 1])) {
        i++;
        buf += raw[i];
      }
      const nextCh = raw[i + 1];
      const nextTwo = raw.slice(i + 1, i + 4);
      const isDecimal = ch === '.' && i > 0 && /\d/.test(raw[i - 1]) && /\d/.test(nextCh || '');
      const isAbbr = ch === '.' && abbrs.test(buf.replace(/["”’)\]]+$/, ''));
      const isEllipsis = ch === '.' && nextCh === '.';
      const isEndOrSpaceStart = !nextCh || /^\s+(?:[A-Z“"‘'(\[]|\[\[\d+\]\])/.test(nextTwo + raw.slice(i + 4, i + 10));

      if (!isDecimal && !isAbbr && !isEllipsis && isEndOrSpaceStart) {
        const trimmed = buf.trim();
        if (trimmed) sentences.push(trimmed);
        buf = '';
        while (i + 1 < raw.length && raw[i + 1] === ' ') i++;
      }
    }
    i++;
  }
  if (buf.trim()) sentences.push(buf.trim());
  return sentences;
}

const TOKEN_REGEX = /(\[\[\d+\]\]|[A-Za-z]+(?:['’-][A-Za-z]+)*|[^A-Za-z[\]]+|\[|\])/g;
const WORD_REGEX = /^[A-Za-z]+(?:['’-][A-Za-z]+)*$/;
const BLANK_REGEX = /^\[\[(\d+)\]\]$/;

interface ParsedToken {
  kind: 'blank' | 'word' | 'text';
  raw: string;
  norm?: string;
  wordIdx?: number;
  qNum?: number;
}

interface ParsedSentence {
  raw: string;
  clean: string;
  tokens: ParsedToken[];
}

/**
 * High-performance InteractiveText:
 * - React.memo prevents re-rendering untouched paragraphs when answering questions
 * - Single useMemo pre-tokenizes sentences once per paragraph text
 * - Single delegated click handler eliminates thousands of per-word JS closures on mobile/iPad
 * - Zero inline SVG bookmark trees per sentence (replaces ~250 SVG DOM subtrees with light CSS glyphs)
 */
export const InteractiveText: React.FC<InteractiveTextProps> = memo(function InteractiveText({
  text,
  mode,
  sectionId,
  sectionLabel,
  paragraphIndex,
  paragraphTranslation = '',
  savedVocabSet,
  savedSentenceSet,
  activeLookupWord,
  onWordClick,
  onSentenceClick,
  clozeAnswers,
  clozeOptionMap,
  clozeGraded,
  onBlankClick,
  disableSentenceBookmark = false,
}) {
  const parsedSentences = useMemo<ParsedSentence[]>(() => {
    const list = splitIntoSentences(text);
    return list.map((sent) => {
      const clean = sent.replace(/\[\[(\d+)\]\]/g, '(__$1__)');
      const rawTokens = sent.match(TOKEN_REGEX) || [sent];
      let wordCounter = 0;
      const tokens: ParsedToken[] = rawTokens.map((tok) => {
        const bm = tok.match(BLANK_REGEX);
        if (bm) return { kind: 'blank', raw: tok, qNum: Number(bm[1]) };
        if (WORD_REGEX.test(tok)) {
          const idx = wordCounter++;
          return {
            kind: 'word',
            raw: tok,
            norm: tok.toLowerCase().replace(/[’‘]/g, "'").replace(/'s$/, ''),
            wordIdx: idx,
          };
        }
        return { kind: 'text', raw: tok };
      });
      return { raw: sent, clean, tokens };
    });
  }, [text]);

  const handleDelegatedClick = (e: React.MouseEvent<HTMLSpanElement>) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;

    // 1. Cloze inline blank pill
    const blankBtn = target.closest('[data-blank]') as HTMLElement | null;
    if (blankBtn) {
      e.stopPropagation();
      const qn = Number(blankBtn.dataset.blank);
      if (qn) onBlankClick?.(qn);
      return;
    }

    // 2. Mini sentence bookmark button
    const bmBtn = target.closest('[data-bm]') as HTMLElement | null;
    if (bmBtn) {
      e.stopPropagation();
      const sIdx = Number(bmBtn.dataset.bm);
      const ps = parsedSentences[sIdx];
      if (ps) {
        onSentenceClick({
          sentence: ps.clean,
          sectionId,
          sectionLabel,
          paragraphIndex,
          paragraphTranslation,
        });
      }
      return;
    }

    // 3. Sentence mode click anywhere on a sentence unit
    if (mode === 'sentence' && !disableSentenceBookmark) {
      const sentEl = target.closest('[data-si]') as HTMLElement | null;
      if (sentEl) {
        e.stopPropagation();
        const sIdx = Number(sentEl.dataset.si);
        const ps = parsedSentences[sIdx];
        if (ps) {
          onSentenceClick({
            sentence: ps.clean,
            sectionId,
            sectionLabel,
            paragraphIndex,
            paragraphTranslation,
          });
        }
      }
      return;
    }

    // 4. Word mode click on any English word token
    // Skip single-word click if user just dragged to select a multi-word phrase (Plan B)
    const selStr = typeof window !== 'undefined' ? window.getSelection()?.toString().trim() || '' : '';
    if (selStr && selStr.split(/\s+/).filter(Boolean).length >= 2) {
      return;
    }

    const wordEl = target.closest('[data-w]') as HTMLElement | null;
    if (wordEl) {
      e.stopPropagation();
      const sIdx = Number(wordEl.dataset.wsi);
      const wordIndex = Number(wordEl.dataset.wi ?? -1);
      const norm = wordEl.dataset.w || '';
      const displayWord = wordEl.textContent || norm;
      const ps = parsedSentences[sIdx];
      onWordClick({
        word: norm,
        displayWord,
        wordIndex,
        sentence: ps ? ps.clean : text,
        sectionId,
        sectionLabel,
        paragraphIndex,
        paragraphTranslation,
        rect: wordEl.getBoundingClientRect(),
      });
    }
  };

  return (
    <span className="itx-root" data-section-label={sectionLabel} onClick={handleDelegatedClick}>
      {parsedSentences.map((ps, sIdx) => {
        const isCollected = savedSentenceSet.has(ps.clean) || savedSentenceSet.has(ps.raw);
        const isSentenceMode = mode === 'sentence' && !disableSentenceBookmark;

        return (
          <span
            key={sIdx}
            data-si={isSentenceMode ? sIdx : undefined}
            className={`sentence-unit ${isCollected ? 'collected' : ''} ${isSentenceMode ? 'sentence-mode' : ''}`}
            title={isSentenceMode ? '点击收藏/精析此长难句' : undefined}
          >
            {ps.tokens.map((tok, tIdx) => {
              if (tok.kind === 'blank' && tok.qNum) {
                const qNum = tok.qNum;
                const chosenLetter = clozeAnswers?.[String(qNum)];
                const chosenWord = chosenLetter ? clozeOptionMap?.[qNum]?.[chosenLetter] : '';
                const graded = clozeGraded?.[qNum];
                let statusCls = '';
                if (graded) statusCls = graded.isCorrect ? 'correct' : 'wrong';
                else if (chosenLetter) statusCls = 'answered';

                return (
                  <button
                    key={tIdx}
                    type="button"
                    data-blank={qNum}
                    className={`cloze-blank-pill ${statusCls}`}
                    title={`点击定位完形第 ${qNum} 题`}
                  >
                    <span>{qNum}</span>
                    {chosenWord && (
                      <span style={{ fontFamily: 'var(--font-serif-en)', fontWeight: 600 }}>
                        {chosenWord}
                      </span>
                    )}
                    {graded && !graded.isCorrect && clozeOptionMap?.[qNum]?.[graded.correctAnswer] && (
                      <span style={{ fontSize: '11px', opacity: 0.9 }}>
                        → {clozeOptionMap[qNum][graded.correctAnswer]}
                      </span>
                    )}
                  </button>
                );
              }

              if (tok.kind === 'word' && tok.norm) {
                if (isSentenceMode) {
                  return <React.Fragment key={tIdx}>{tok.raw}</React.Fragment>;
                }
                const isSaved = savedVocabSet.has(tok.norm);
                const isActive = activeLookupWord === `${paragraphIndex}-${sIdx}-${tIdx}`;
                return (
                  <span
                    key={tIdx}
                    data-w={tok.norm}
                    data-wsi={sIdx}
                    data-wi={tok.wordIdx}
                    className={`word-token${isSaved ? ' saved' : ''}${isActive ? ' active-lookup' : ''}`}
                  >
                    {tok.raw}
                  </span>
                );
              }

              return <React.Fragment key={tIdx}>{tok.raw}</React.Fragment>;
            })}

            {!disableSentenceBookmark && mode === 'word' && (
              <button
                type="button"
                data-bm={sIdx}
                className={`sentence-bookmark-mini ${isCollected ? 'collected' : ''}`}
                title={isCollected ? '已收藏到长难句本（点击查看精析）' : '收藏此句到长难句本'}
                aria-label="收藏长难句"
              >
                {isCollected ? '★' : '☆'}
              </button>
            )}
            {sIdx < parsedSentences.length - 1 ? ' ' : ''}
          </span>
        );
      })}
    </span>
  );
});
