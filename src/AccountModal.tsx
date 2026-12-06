import { useState } from 'react';
import { cloudSync, type CloudUser, type SyncStatus } from './cloudSync';

interface AccountModalProps {
  user: CloudUser | null;
  status: SyncStatus;
  lastSyncedAt: string | null;
  lastError: string | null;
  onClose: () => void;
  onAuthComplete: (user: CloudUser, mergeGuest: boolean) => Promise<void>;
  onForceSync: () => Promise<void>;
  onLogout: () => Promise<void>;
}

export function AccountModal({
  user,
  status,
  lastSyncedAt,
  lastError,
  onClose,
  onAuthComplete,
  onForceSync,
  onLogout,
}: AccountModalProps) {
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [mergeGuest, setMergeGuest] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPwdForm, setShowPwdForm] = useState(false);
  const [curPwd, setCurPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [pwdMsg, setPwdMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (tab === 'register' && password !== confirmPwd) {
      setError('两次输入的密码不一致');
      return;
    }
    setBusy(true);
    try {
      const authed =
        tab === 'register'
          ? await cloudSync.register(username, password)
          : await cloudSync.login(username, password);
      await onAuthComplete(authed, mergeGuest);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败，请稍后重试');
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await onLogout();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="cloud-modal-backdrop" role="presentation" onClick={onClose}>
      <div className="cloud-modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="cloud-modal-head">
          <div>
            <div className="cloud-modal-eyebrow">CLOUDFLARE D1 · 独立云端书房</div>
            <h3>{user ? `账号：${user.displayName}` : '云端账号登录 / 注册'}</h3>
          </div>
          <button type="button" className="cloud-close-btn" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </div>

        {user ? (
          <div className="cloud-account-body">
            <div className="cloud-status-box">
              <div>
                <strong>云端同步状态：</strong>
                <span>
                  {status === 'syncing'
                    ? '正在同步至 Cloudflare D1…'
                    : status === 'error'
                      ? `同步异常（${lastError || '网络错误'}）`
                      : '已连接到 Cloudflare D1 独立数据库'}
                </span>
              </div>
              {lastSyncedAt && (
                <div className="cloud-status-time">
                  最近同步：{new Date(lastSyncedAt).toLocaleString('zh-CN')}
                </div>
              )}
            </div>

            <p className="cloud-hint">
              你的<strong>考研英语生词本、长难句本、十年作答记录、AI 诊断日志</strong>以及
              <strong>408 已掌握进度</strong>均由 Cloudflare D1 持久化保存，支持<strong>手机与电脑多端自动同步与无冲突合并</strong>，清理浏览器缓存也不会丢失。
            </p>

            {showPwdForm && (
              <div style={{ marginBottom: '14px', padding: '12px', background: '#f5f0e5', borderRadius: '10px' }}>
                <div style={{ fontSize: '13px', fontWeight: 700, marginBottom: '8px' }}>修改登录密码</div>
                <label className="cloud-field">
                  <span>当前密码</span>
                  <input type="password" value={curPwd} onChange={(e) => setCurPwd(e.target.value)} placeholder="输入当前密码" />
                </label>
                <label className="cloud-field">
                  <span>新密码（至少 6 位）</span>
                  <input type="password" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} placeholder="输入新密码" />
                </label>
                {pwdMsg && <div style={{ fontSize: '12px', marginBottom: '8px', color: pwdMsg.includes('成功') ? '#265c43' : '#a53328' }}>{pwdMsg}</div>}
                <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                  <button type="button" className="cloud-close-btn" style={{ width: 'auto', padding: '0 10px', fontSize: '12px' }} onClick={() => setShowPwdForm(false)}>取消</button>
                  <button
                    type="button"
                    className="cloud-btn-primary"
                    style={{ padding: '6px 12px', fontSize: '12.5px' }}
                    disabled={busy}
                    onClick={async () => {
                      setPwdMsg(null);
                      setBusy(true);
                      try {
                        await cloudSync.changePassword(curPwd, newPwd);
                        setPwdMsg('密码修改成功！下次登录请使用新密码。');
                        setCurPwd('');
                        setNewPwd('');
                      } catch (err) {
                        setPwdMsg(err instanceof Error ? err.message : '修改失败');
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    确认修改
                  </button>
                </div>
              </div>
            )}

            <div className="cloud-actions-row">
              <button
                type="button"
                className="cloud-btn-primary"
                disabled={busy || status === 'syncing'}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onForceSync();
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {status === 'syncing' ? '双向同步中…' : '立即双向同步'}
              </button>
              <button
                type="button"
                className="cloud-close-btn"
                style={{ width: 'auto', padding: '0 12px', height: '38px', fontSize: '13px', fontWeight: 600 }}
                onClick={() => {
                  setShowPwdForm((v) => !v);
                  setPwdMsg(null);
                }}
              >
                修改密码
              </button>
              <button type="button" className="cloud-btn-danger" disabled={busy} onClick={handleSignOut}>
                退出账号
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="cloud-form">
            <div className="cloud-tabs">
              <button
                type="button"
                className={tab === 'login' ? 'active' : ''}
                onClick={() => {
                  setTab('login');
                  setError(null);
                }}
              >
                登录已有账号
              </button>
              <button
                type="button"
                className={tab === 'register' ? 'active' : ''}
                onClick={() => {
                  setTab('register');
                  setError(null);
                }}
              >
                注册独立账号
              </button>
            </div>

            <p className="cloud-hint">
              无需邮箱验证，自定一个用户名与密码即可拥有独立的云端生词本、长难句本、刷题与 AI 诊断记录（由 Cloudflare D1 持久化保存）。
            </p>

            <label className="cloud-field">
              <span>账号名（2–24 位中文/字母/数字）</span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={24}
                autoComplete="username"
                placeholder="例如：ljp2027"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </label>

            <label className="cloud-field">
              <span>密码（至少 6 位）</span>
              <input
                type="password"
                required
                minLength={6}
                maxLength={128}
                autoComplete={tab === 'register' ? 'new-password' : 'current-password'}
                placeholder="请输入密码"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>

            {tab === 'register' && (
              <label className="cloud-field">
                <span>确认密码</span>
                <input
                  type="password"
                  required
                  minLength={6}
                  maxLength={128}
                  autoComplete="new-password"
                  placeholder="再次输入密码"
                  value={confirmPwd}
                  onChange={(e) => setConfirmPwd(e.target.value)}
                />
              </label>
            )}

            <label className="cloud-checkbox">
              <input
                type="checkbox"
                checked={mergeGuest}
                onChange={(e) => setMergeGuest(e.target.checked)}
              />
              <span>将本机未登录时的生词本、长难句与做题记录合并同步到该账号</span>
            </label>

            {error && <div className="cloud-error">{error}</div>}

            <button type="submit" className="cloud-btn-primary cloud-submit" disabled={busy}>
              {busy ? '处理中…' : tab === 'register' ? '创建独立云端账号并同步' : '登录并同步云端记录'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
