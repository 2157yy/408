import React, { useMemo } from 'react';
import { Bookmark, BookmarkCheck } from 'lucide-react';

export interface WordClickPayload {
  word: string;
  displayWord: string;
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
      // Absorb closing quote or parenthesis right after terminal punctuation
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

// Tokenize a sentence into Cloze blanks [[n]], clickable words, and punctuation/spaces
const TOKEN_REGEX = /(\[\[\d+\]\]|[A-Za-z]+(?:['’-][A-Za-z]+)*|[^A-Za-z[\]]+|\[|\])/g;

export const InteractiveText: React.FC<InteractiveTextProps> = ({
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
}) => {
  const sentences = useMemo(() => splitIntoSentences(text), [text]);

  return (
    <>
      {sentences.map((sent, sIdx) => {
        const cleanForSave = sent.replace(/\[\[(\d+)\]\]/g, '(__$1__)');
        const isCollected = savedSentenceSet.has(cleanForSave) || savedSentenceSet.has(sent);
        const tokens = sent.match(TOKEN_REGEX) || [sent];

        const handleSentenceAction = (e: React.MouseEvent) => {
          e.stopPropagation();
          onSentenceClick({
            sentence: cleanForSave,
            sectionId,
            sectionLabel,
            paragraphIndex,
            paragraphTranslation,
          });
        };

        return (
          <span
            key={sIdx}
            className={`sentence-unit ${isCollected ? 'collected' : ''} ${mode === 'sentence' && !disableSentenceBookmark ? 'sentence-mode' : ''}`}
            onClick={mode === 'sentence' && !disableSentenceBookmark ? handleSentenceAction : undefined}
            title={mode === 'sentence' && !disableSentenceBookmark ? '点击收藏/精析此长难句' : undefined}
          >
            {tokens.map((tok, tIdx) => {
              // Cloze inline blank [[n]]
              const blankMatch = tok.match(/^\[\[(\d+)\]\]$/);
              if (blankMatch) {
                const qNum = Number(blankMatch[1]);
                const chosenLetter = clozeAnswers?.[String(qNum)];
                const chosenWord = chosenLetter ? clozeOptionMap?.[qNum]?.[chosenLetter] : '';
                const graded = clozeGraded?.[qNum];
                let statusCls = '';
                if (graded) {
                  statusCls = graded.isCorrect ? 'correct' : 'wrong';
                } else if (chosenLetter) {
                  statusCls = 'answered';
                }
                return (
                  <button
                    key={tIdx}
                    type="button"
                    className={`cloze-blank-pill ${statusCls}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onBlankClick?.(qNum);
                    }}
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

              // English word token
              if (/^[A-Za-z]+(?:['’-][A-Za-z]+)*$/.test(tok)) {
                const norm = tok.toLowerCase().replace(/[’‘]/g, "'").replace(/'s$/, '');
                const isSaved = savedVocabSet.has(norm);
                const isActive = activeLookupWord === `${paragraphIndex}-${sIdx}-${tIdx}`;

                if (mode === 'sentence' && !disableSentenceBookmark) {
                  return <span key={tIdx}>{tok}</span>;
                }

                return (
                  <span
                    key={tIdx}
                    className={`word-token ${isSaved ? 'saved' : ''} ${isActive ? 'active-lookup' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onWordClick({
                        word: norm,
                        displayWord: tok,
                        sentence: cleanForSave,
                        sectionId,
                        sectionLabel,
                        paragraphIndex,
                        paragraphTranslation,
                        rect: (e.currentTarget as HTMLElement).getBoundingClientRect(),
                      });
                    }}
                  >
                    {tok}
                  </span>
                );
              }

              return <React.Fragment key={tIdx}>{tok}</React.Fragment>;
            })}

            {!disableSentenceBookmark && mode === 'word' && (
              <button
                type="button"
                className={`sentence-bookmark-mini ${isCollected ? 'collected' : ''}`}
                onClick={handleSentenceAction}
                title={isCollected ? '已收藏到长难句本（点击查看精析）' : '收藏此句到长难句本'}
                aria-label="收藏长难句"
              >
                {isCollected ? <BookmarkCheck size={13} /> : <Bookmark size={12} />}
              </button>
            )}
            {sIdx < sentences.length - 1 ? ' ' : ''}
          </span>
        );
      })}
    </>
  );
};
