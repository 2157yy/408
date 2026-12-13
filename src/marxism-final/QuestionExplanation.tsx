import { BookOpen, CheckCircle2, Eye, Lightbulb, XCircle } from 'lucide-react';
import { buildExplanationContent } from './helpers';
import type { HandbookTopic, RawQuizQuestion } from './types';

interface QuestionExplanationProps {
  question: RawQuizQuestion;
  topic: HandbookTopic | undefined;
  userSelected?: string[];
  submitted?: boolean;
  isCorrect?: boolean;
  noteSelfCheck?: boolean;
}

export function QuestionExplanation({
  question,
  topic,
  userSelected,
  submitted,
  isCorrect,
  noteSelfCheck,
}: QuestionExplanationProps) {
  const info = buildExplanationContent(question, topic);
  const ansText = question.answer.join('、');

  return (
    <section className="mf-exp-panel" aria-label="答案与解析">
      <div className="mf-exp-head">
        <div className="mf-exp-head-left">
          <span className="mf-ans-badge">正确答案：{ansText}</span>
          {submitted ? (
            isCorrect ? (
              <span className="mf-status-pill is-correct">
                <CheckCircle2 size={13} />
                回答正确
              </span>
            ) : (
              <span className="mf-status-pill is-wrong">
                <XCircle size={13} />
                你的选择：{userSelected?.length ? userSelected.join('、') : '未选'} · 已记入错题本
              </span>
            )
          ) : noteSelfCheck ? (
            <span className="mf-status-pill is-neutral">
              <Eye size={13} />
              笔记自测核对
            </span>
          ) : null}
        </div>
        <div className="mf-xiao-ref">
          <BookOpen size={13} />
          <span>{info.xiaoRef}</span>
        </div>
      </div>

      <div className="mf-exp-body">
        <p className="mf-exp-lead">{info.lead}</p>
        <p className="mf-exp-core">
          <strong>【肖册考点精析】</strong>
          {info.xiaoCore}
        </p>
      </div>

      {info.plainAnalogy && (
        <div className={`mf-plain-box ${info.isPhilosophy ? 'is-philosophy' : ''}`}>
          <div className="mf-plain-title">
            <Lightbulb size={14} />
            <span>
              {info.isPhilosophy
                ? '大白话 · 哲学抽象概念与身边案例'
                : '大白话 · 身边案例助记'}
            </span>
          </div>
          <p>{info.plainAnalogy}</p>
        </div>
      )}
    </section>
  );
}
