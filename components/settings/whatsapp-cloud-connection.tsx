'use client';

import { useCallback, useEffect, useState } from 'react';

type SignupConfig = { appId: string; configId: string; version: string };
type CloudStatus = {
  configured: boolean;
  signup: SignupConfig | null;
  connection: { phone: string; templateStatus: string; registrationStatus: string; tokenExpiresAt: string | null } | null;
};
type MetaLoginResponse = { authResponse?: { code?: string } };
type MetaSDK = {
  init: (options: { appId: string; cookie: boolean; xfbml: boolean; version: string }) => void;
  login: (callback: (response: MetaLoginResponse) => void, options: Record<string, unknown>) => void;
};

declare global {
  interface Window { FB?: MetaSDK; fbAsyncInit?: () => void }
}

async function loadMetaSDK(config: SignupConfig): Promise<void> {
  if (window.FB) {
    window.FB.init({ appId: config.appId, cookie: true, xfbml: false, version: config.version });
    return;
  }
  await new Promise<void>((resolve, reject) => {
    const timeout = window.setTimeout(() => reject(new Error('A Meta não respondeu. Tente novamente.')), 15000);
    window.fbAsyncInit = () => {
      window.clearTimeout(timeout);
      window.FB?.init({ appId: config.appId, cookie: true, xfbml: false, version: config.version });
      resolve();
    };
    if (!document.getElementById('facebook-jssdk')) {
      const script = document.createElement('script');
      script.id = 'facebook-jssdk';
      script.src = 'https://connect.facebook.net/pt_BR/sdk.js';
      script.async = true;
      script.onerror = () => { window.clearTimeout(timeout); reject(new Error('Não foi possível carregar o cadastro da Meta.')); };
      document.head.appendChild(script);
    }
  });
}

export function WhatsAppCloudConnection() {
  const [status, setStatus] = useState<CloudStatus | null>(null);
  const [state, setState] = useState<string | null>(null);
  const [sdkReady, setSdkReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadState = useCallback(async () => {
    const response = await fetch('/api/whatsapp/connect/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store' });
    if (!response.ok) throw new Error('Não foi possível iniciar o cadastro da Meta.');
    const data = await response.json() as { state: string };
    setState(data.state);
    return data.state;
  }, []);

  const refresh = useCallback(async () => {
    const response = await fetch('/api/whatsapp/connection', { cache: 'no-store' });
    if (!response.ok) throw new Error('Não foi possível consultar a integração da barbearia.');
    const data = await response.json() as CloudStatus;
    setStatus(data);
    return data;
  }, []);

  useEffect(() => {
    let active = true;
    void refresh().then(async (data) => {
      if (!active || !data.signup) return;
      await Promise.all([loadMetaSDK(data.signup), loadState()]);
      if (active) setSdkReady(true);
    }).catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Meta indisponível.'); });
    return () => { active = false; };
  }, [refresh, loadState]);

  const connect = () => {
    if (!status?.signup || !state || !sdkReady || !window.FB || busy) return;
    setBusy(true);
    setError(null);
    let code: string | null = null;
    let ids: { wabaId: string; phoneId: string } | null = null;
    let finishing = false;
    const timeout = window.setTimeout(() => {
      window.removeEventListener('message', handleMessage);
      setBusy(false);
      setError('O cadastro expirou ou foi interrompido. Tente novamente.');
      void loadState().catch(() => setState(null));
    }, 120000);
    const cleanup = () => {
      window.clearTimeout(timeout);
      window.removeEventListener('message', handleMessage);
    };
    const finish = () => {
      if (!code || !ids || finishing) return;
      finishing = true;
      cleanup();
      void (async () => {
        try {
          const response = await fetch('/api/whatsapp/connect/finish', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code, state, ...ids }),
          });
          const result = await response.json() as { error?: string };
          if (!response.ok) throw new Error(result.error ?? 'Meta não concluiu a integração.');
          await refresh();
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : 'Falha ao ligar o WhatsApp.');
        } finally {
          setBusy(false);
          void loadState().catch(() => setState(null));
        }
      })();
    };
    const handleMessage = (event: MessageEvent) => {
      if (!['https://www.facebook.com', 'https://web.facebook.com'].includes(event.origin)) return;
      try {
        const payload = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if (payload?.type !== 'WA_EMBEDDED_SIGNUP') return;
        if (payload.event === 'FINISH' && /^\d+$/.test(payload.data?.waba_id) && /^\d+$/.test(payload.data?.phone_number_id)) {
          ids = { wabaId: payload.data.waba_id, phoneId: payload.data.phone_number_id };
          finish();
        } else if (payload.event === 'CANCEL' || payload.event === 'ERROR') {
          cleanup();
          setBusy(false);
          void loadState().catch(() => setState(null));
        }
      } catch { /* unrelated postMessage */ }
    };
    window.addEventListener('message', handleMessage);
    window.FB.login((response) => {
      if (response.authResponse?.code) {
        code = response.authResponse.code;
        finish();
      } else {
        cleanup();
        setBusy(false);
        void loadState().catch(() => setState(null));
      }
    }, {
      config_id: status.signup.configId,
      response_type: 'code', override_default_response_type: true,
      extras: { setup: {} },
    });
  };

  const register = async () => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/whatsapp/register', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? 'A Meta recusou o registro.');
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Falha ao registrar o número.'); }
    finally { setPin(''); setBusy(false); }
  };

  const disconnect = async () => {
    if (!window.confirm('Desligar o envio automático deste número? Os agendamentos continuarão funcionando.')) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/whatsapp/connection', { method: 'DELETE' });
      if (!response.ok) throw new Error('Não foi possível desligar a integração.');
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Erro ao desligar.'); }
    finally { setBusy(false); }
  };

  return (
    <div className="mt-5 rounded-xl border border-zinc-200 p-4">
      <h4 className="font-semibold text-chumbo-900">Envio automático pela Meta</h4>
      <p className="mt-1 text-sm text-zinc-600">Cada barbearia autoriza o próprio número no cadastro oficial da Meta. O WhatsApp Web manual continua disponível na Agenda.</p>
      {status?.connection && <p className="mt-3 text-sm text-zinc-700">Número autorizado: <strong>{status.connection.phone}</strong> · {status.connection.registrationStatus !== 'registered'
        ? 'Registro do número pendente'
        : status.connection.templateStatus === 'TOKEN_EXPIRED'
          ? 'Autorização expirada; reconecte pela Meta'
        : status.connection.templateStatus === 'APPROVED'
          ? 'Confirmações automáticas prontas'
        : status.connection.templateStatus === 'NEEDS_TEMPLATE'
          ? 'Modelo de confirmação precisa de atenção na Meta'
          : `Modelo de confirmação: ${status.connection.templateStatus.toLowerCase()}`}</p>}
      {status?.connection?.tokenExpiresAt && Date.parse(status.connection.tokenExpiresAt) - Date.now() < 7 * 86400000 && (
        <p role="alert" className="mt-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          {Date.parse(status.connection.tokenExpiresAt) <= Date.now()
            ? 'A autorização da Meta expirou. Reconecte o WhatsApp para retomar as mensagens automáticas.'
            : 'A autorização da Meta está perto de expirar. Reconecte o WhatsApp para evitar a interrupção das mensagens automáticas.'}
        </p>
      )}
      {status?.connection && status.connection.registrationStatus !== 'registered' && (
        <div className="mt-3 rounded-lg bg-amber-50 p-3">
          <label htmlFor="whatsapp-meta-pin" className="text-xs font-medium text-amber-900">Finalize o cadastro com o PIN de verificação em duas etapas do número na Meta (seis dígitos).</label>
          <div className="mt-2 flex flex-wrap gap-2">
            <input id="whatsapp-meta-pin" type="password" inputMode="numeric" autoComplete="off" maxLength={6}
              value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 6))}
              className="w-40 rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm" placeholder="PIN da Meta" />
            <button type="button" onClick={() => void register()} disabled={pin.length !== 6 || busy}
              className="rounded-lg bg-amber-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Registrar número</button>
          </div>
          <p className="mt-2 text-xs text-amber-800">O PIN é enviado diretamente à Meta e não é guardado pelo Fluxo Real.</p>
        </div>
      )}
      {status?.configured ? (
        <button type="button" onClick={connect} disabled={!sdkReady || !state || busy}
          className="mt-3 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60">
          {busy ? 'Aguardando a Meta…' : status.connection ? 'Reconectar pela Meta' : 'Conectar WhatsApp pela Meta'}
        </button>
      ) : <p className="mt-3 text-xs text-amber-700">A ligação automática será liberada quando o aplicativo empresarial do Fluxo Real estiver configurado e autorizado pela Meta.</p>}
      {status?.connection && (
        <button type="button" onClick={() => void disconnect()} disabled={busy}
          className="ml-3 mt-3 rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-600 disabled:opacity-50">
          Desligar integração
        </button>
      )}
      {error && <p role="alert" className="mt-2 text-xs text-red-600">{error}</p>}
      {status?.connection && <p className="mt-2 text-xs text-zinc-500">Desligar interrompe os envios nesta plataforma. Para retirar também o acesso concedido à Meta, revogue a permissão no painel empresarial da Meta.</p>}
      {status?.connection && status.connection.templateStatus !== 'APPROVED' && <p className="mt-2 text-xs text-zinc-500">A Meta precisa aprovar o modelo de confirmação antes de iniciar o envio automático. Os agendamentos continuam funcionando normalmente.</p>}
    </div>
  );
}
