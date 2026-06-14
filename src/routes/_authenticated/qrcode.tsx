import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { fetchSessionStatus, statusMessage } from "@/services/status";
import { getSessaoAtual, setSessaoAtual } from "@/lib/sessao-atual";
import { getPreferredWhatsappSessionId, isWhatsappSessionOnline } from "@/lib/whatsapp-sessions";

export const Route = createFileRoute("/_authenticated/qrcode")({
  validateSearch: (s: Record<string, unknown>) => ({
    id: typeof s.id === "string" ? s.id : undefined,
  }),
  component: QrCodePage,
});

const API_BASE = "https://automacao-promocoes-production.up.railway.app";
const CONECTAR_URL = `${API_BASE}/conectar`;

function authHeaders(extra: Record<string, string> = {}) {
  const token =
    typeof window !== "undefined" ? localStorage.getItem("token") : null;
  return {
    ...extra,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}


function QrCodePage() {
  const search = Route.useSearch();
  const [SESSION_ID, setSessionId] = useState(() => search.id || getSessaoAtual());
  const QR_URL = `${API_BASE}/qr/${SESSION_ID}`;

  const [qrImage, setQrImage] = useState<string | null>(null);
  const [conectado, setConectado] = useState(false);
  const [statusStr, setStatusStr] = useState<string | null>(null);
  const [raw, setRaw] = useState<any>(null);
  const [rawStatus, setRawStatus] = useState<any>(null);
  const [info, setInfo] = useState<string>("Iniciando sessão...");
  const conectouRef = useRef(false);
  const loadingTicksRef = useRef(0);
  const conectadoRef = useRef(false);

  useEffect(() => {
    if (search.id) {
      setSessaoAtual(search.id);
      setSessionId(search.id);
      return;
    }
    getPreferredWhatsappSessionId().then(setSessionId).catch(() => undefined);
  }, [search.id]);

  useEffect(() => {
    let cancelled = false;

    const conectar = async () => {
      try {
        const res = await fetch(CONECTAR_URL, {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ id: SESSION_ID }),
        });
        const data = await res.json().catch(() => ({}));
        console.log("[QR] /conectar response:", res.status, data);
        if (!cancelled) setInfo(`Sessão iniciada (${res.status}). Aguardando QR...`);
      } catch (err) {
        console.error("[QR] /conectar erro:", err);
        if (!cancelled) setInfo("Falha ao iniciar sessão. Tentando novamente...");
      }
    };

    const fetchStatus = async (): Promise<boolean> => {
      try {
        const sStatus = await fetchSessionStatus(SESSION_ID);
        if (cancelled) return false;
        console.log("[STATUS] data:", sStatus.raw);
        setRawStatus(sStatus.raw);
        setStatusStr(sStatus.status);
        const isConnected = sStatus.conectado || isWhatsappSessionOnline(sStatus.raw);
        setConectado(isConnected);
        conectadoRef.current = isConnected;
        setInfo(statusMessage(sStatus.status));
        if (isConnected) {
          setQrImage(null);
        }
        return isConnected;
      } catch (err) {
        console.error("[STATUS] erro:", err);
        return false;
      }
    };

    const fetchQr = async () => {
      try {
        const res = await fetch(QR_URL, { headers: authHeaders() });
        const data = await res.json();
        if (cancelled) return;
        console.log("[QR] data:", data);
        setRaw(data);

        if (data.qr) {
          setQrImage(data.qr);
          setInfo("QR Code pronto — escaneie no WhatsApp.");
          loadingTicksRef.current = 0;
          return;
        }

        setQrImage(null);
        if (data.status === "loading") {
          loadingTicksRef.current += 1;
          if (loadingTicksRef.current === 3) {
            setInfo("Sem QR ainda — reiniciando sessão...");
            conectar();
          }
        } else if (data.status === "ready") {
          setInfo("Sessão já conectada.");
        } else {
          setInfo(`Status: ${data.status ?? "desconhecido"}`);
        }
      } catch (err) {
        console.error("[QR] erro:", err);
        if (!cancelled) setRaw({ error: String(err) });
      }
    };

    const tick = async () => {
      const isConnected = await fetchStatus();
      if (isConnected) return;
      await fetchQr();
    };

    const start = async () => {
      const isConnected = await fetchStatus();
      if (isConnected) return;
      if (!conectouRef.current) {
        conectouRef.current = true;
        await conectar();
      }
      await fetchQr();
    };

    start();
    const interval = setInterval(() => {
      tick();
    }, 3000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [SESSION_ID]);

  return (
    <div className="min-h-full p-6 md:p-10">
      <div className="mx-auto max-w-xl">
        <h1 className="mb-6 text-center text-3xl font-semibold text-foreground">
          Conectar dispositivo
        </h1>

        <div className="card-modern flex flex-col items-center gap-4 p-6">
          {conectado ? (
            <div className="flex h-[300px] w-[300px] items-center justify-center rounded-lg border border-dashed border-green-500/40 bg-green-500/10 p-4 text-center text-sm font-medium text-green-600">
              WhatsApp conectado com sucesso ✅
            </div>
          ) : qrImage ? (
            <img src={qrImage} width={300} alt="QR Code WhatsApp" />
          ) : (
            <div className="flex h-[300px] w-[300px] items-center justify-center rounded-lg border border-dashed border-border text-center text-sm text-muted-foreground">
              Aguardando QR Code...
            </div>
          )}
          <p className="text-xs text-muted-foreground">{info}</p>
          <p className="text-xs text-muted-foreground">
            Atualizando a cada 3s · Sessão {SESSION_ID}
            {statusStr ? ` · status: ${statusStr}` : ""}
          </p>
        </div>

        <div className="mt-6">
          <p className="mb-2 text-xs font-semibold text-muted-foreground">
            /status/{SESSION_ID} (debug):
          </p>
          <pre className="max-h-32 overflow-auto rounded-lg border border-border bg-muted p-3 text-xs">
{JSON.stringify(rawStatus, null, 2)}
          </pre>
        </div>

        <div className="mt-6">
          <p className="mb-2 text-xs font-semibold text-muted-foreground">
            Resposta bruta (debug):
          </p>
          <pre className="max-h-64 overflow-auto rounded-lg border border-border bg-muted p-3 text-xs">
{JSON.stringify(
  raw && raw.qr
    ? {
        ...raw,
        qr: `${String(raw.qr).slice(0, 60)}... (${String(raw.qr).length} chars)`,
      }
    : raw,
  null,
  2,
)}
          </pre>
        </div>
      </div>
    </div>
  );
}
