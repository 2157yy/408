import React, { useEffect, useRef, useState } from 'react';
import { Download, Settings, Upload, X } from 'lucide-react';
import { api } from '../api';

interface SettingsModalProps {
  onClose: () => void;
  onSaved: () => void;
  onToast: (msg: string) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ onClose, onSaved, onToast }) => {
  const [targetScore, setTargetScore] = useState(75);
  const [aiProvider, setAiProvider] = useState('local');
  const [aiApiKey, setAiApiKey] = useState('');
  const [aiModel, setAiModel] = useState('');
  const [hasKey, setHasKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api.getAILog().then((res) => {
      setTargetScore(res.settings.targetScore);
      setAiProvider(res.settings.aiProvider);
      setHasKey(res.settings.hasApiKey);
      setAiModel(res.settings.aiModel || '');
    }).catch(() => {});
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.updateSettings({
        targetScore,
        aiProvider,
        ...(aiApiKey.trim() ? { aiApiKey: aiApiKey.trim() } : {}),
        aiModel: aiModel.trim(),
      });
      onSaved();
      onToast('备考目标与 AI 诊断引擎配置已保存！');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    const json = api.exportBackup();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kaoyan-english2-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('已导出英语作答记录、生词本、长难句本与 AI 日志备份！');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        api.importBackup(String(reader.result || ''));
        onSaved();
        onToast('学习记录备份导入成功！');
        onClose();
      } catch {
        onToast('导入失败：请选择有效的 JSON 备份文件');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ width: '520px' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
          <h3 style={{ margin: 0, fontFamily: 'var(--font-serif-cn)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Settings size={18} color="var(--navy)" /> 备考目标、AI 引擎与数据备份
          </h3>
          <button type="button" className="icon-btn" style={{ padding: '4px 7px' }} onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div style={{ marginBottom: '16px' }}>
          <label style={{ display: 'block', fontSize: '13.5px', fontWeight: 600, marginBottom: '6px' }}>
            考研英语（二）目标分数：{targetScore} 分
          </label>
          <input
            type="range"
            min={45}
            max={92}
            value={targetScore}
            onChange={(e) => setTargetScore(Number(e.target.value))}
            style={{ width: '100%' }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', color: 'var(--ink-muted)' }}>
            <span>45分 (国家线)</span>
            <span>65分 (双一流稳线)</span>
            <span>75分 (985高分)</span>
            <span>85+ (顶尖冲刺)</span>
          </div>
        </div>

        <div style={{ marginBottom: '14px' }}>
          <label style={{ display: 'block', fontSize: '13.5px', fontWeight: 600, marginBottom: '6px' }}>
            AI 诊断日志引擎
          </label>
          <select
            className="search-input"
            style={{ width: '100%', borderRadius: '8px' }}
            value={aiProvider}
            onChange={(e) => setAiProvider(e.target.value)}
          >
            <option value="local">内置 30年考研名师诊断引擎（默认 · 零密钥离线可用）</option>
            <option value="gemini">内置引擎 + Gemini API 深度名师点评</option>
            <option value="openai">内置引擎 + OpenAI 兼容 API 深度名师点评</option>
          </select>
        </div>

        {aiProvider !== 'local' && (
          <>
            <div style={{ marginBottom: '12px' }}>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '5px' }}>
                API Key {hasKey ? '（已保存于本机浏览器，留空保持不变）' : '（仅保存在本机浏览器）'}
              </label>
              <input
                type="password"
                className="search-input"
                style={{ width: '100%', borderRadius: '8px' }}
                placeholder={aiProvider === 'gemini' ? 'AIza...' : 'sk-...'}
                value={aiApiKey}
                onChange={(e) => setAiApiKey(e.target.value)}
              />
            </div>
            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '5px' }}>
                模型名称（可选）
              </label>
              <input
                type="text"
                className="search-input"
                style={{ width: '100%', borderRadius: '8px' }}
                placeholder={aiProvider === 'gemini' ? 'gemini-2.5-flash' : 'gpt-4o-mini'}
                value={aiModel}
                onChange={(e) => setAiModel(e.target.value)}
              />
            </div>
          </>
        )}

        <div
          style={{
            marginTop: '16px',
            paddingTop: '14px',
            borderTop: '1px dashed var(--paper-border-strong)',
          }}
        >
          <div style={{ fontSize: '13px', fontWeight: 600, marginBottom: '8px', color: 'var(--ink-secondary)' }}>
            云端部署数据迁移与备份（本地浏览器自动持久化保存）
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button type="button" className="icon-btn" onClick={handleExport}>
              <Download size={14} /> 导出学习记录 JSON
            </button>
            <button type="button" className="icon-btn" onClick={() => fileInputRef.current?.click()}>
              <Upload size={14} /> 导入恢复备份
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              style={{ display: 'none' }}
              onChange={handleImportFile}
            />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '20px' }}>
          <button type="button" className="icon-btn" onClick={onClose}>取消</button>
          <button type="button" className="icon-btn primary" disabled={saving} onClick={handleSave}>
            {saving ? '保存中...' : '保存配置'}
          </button>
        </div>
      </div>
    </div>
  );
};
