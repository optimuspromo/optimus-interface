import { useEffect, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { fetchSessionStatus, statusMessage } from "@/services/status";
import { isWhatsappSessionOnline } from "@/lib/whatsapp-sessions";

const API_BASE = "https://automacao-promocoes-production.up.railway.app";

function authHeaders(extra: Record<string, string> = {}) {
  const token =
    typeof window !== "undefined" ? localStorage.getItem("token") : null;
  return {
    ...extra,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sessionId: string;
  sessionName?: string;
  onConnected?: () => void;
}

export function QrSessionModal({
  open,
  onOpenChange,
  sessionId,
  sessionName,
  onConnected,
}: Props) {
  const [qrImage, setQrImage] = useState<string | null>(null);
  const [conectado, setConectado] = useState(false);
  const [statusStr, setStatusStr] = useState<string | null>(null);
  const [info, setInfo] = useState<string>("Iniciando sessão...");
  const conectouRef = useRef(false);
  const loadingTicksRef = useRef(0);
  const notifiedRef = useRef(false);

  useEffect(() => {
    if (!open || !sessionId) return;

    const CONECTAR_URL = `${API_BASE}/conectar`;
    const QR_URL = `${API_BASE}/qr/${sessionId}`;
    let cancelled = false;

    // reset por abertura
    setQrImage(null);
    setConectado(false);
    setStatusStr(null);
    setInfo("Iniciando sessão...");
    conectouRef.current = false;
    loadingTicksRef.current = 0;
    notifiedRef.current = false;

    const conectar = async () => {
      try {
        const res = await fetch(CONECTAR_URL, {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ id: sessionId }),
        });
        await res.json().catch(() => ({}));
        if (!cancelled)
          setInfo(`Sessão iniciada (${res.status}). Aguardando QR...`);
      } catch {
        if (!cancelled) setInfo("Falha ao iniciar sessão. Tentando novamente...");
      }
    };

    const fetchStatus = async (): Promise<boolean> => {
      try {
        const s = await fetchSessionStatus(sessionId);
        if (cancelled) return false;
        setStatusStr(s.status);
        const isConnected = s.conectado || isWhatsappSessionOnline(s.raw);
        setConectado(isConnected);
        setInfo(statusMessage(s.status));
        if (isConnected) {
          setQrImage(null);
          if (!notifiedRef.current) {
            notifiedRef.current = true;
            onConnected?.();
          }
        }
        return isConnected;
      } catch {
        return false;
      }
    };

    const fetchQr = async () => {
      try {
        const res = await fetch(QR_URL, { headers: authHeaders() });
        const data = await res.json();
        if (cancelled) return;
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
      } catch {
        /* ignore */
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
    const interval = setInterval(tick, 3000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [open, sessionId, onConnected]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Conectar {sessionName || sessionId}
          </DialogTitle>
          <DialogDescription>
            Escaneie o QR Code com o WhatsApp do dispositivo.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col items-center gap-4 py-2">
          {conectado ? (
            <div className="flex h-[260px] w-[260px] items-center justify-center rounded-lg border border-dashed border-green-500/40 bg-green-500/10 p-4 text-center text-sm font-medium text-green-600">
              Conectado com sucesso ✅
            </div>
          ) : qrImage ? (
            <img
              src={qrImage}
              width={260}
              height={260}
              alt="QR Code WhatsApp"
              className="rounded-lg"
            />
          ) : (
            <div className="flex h-[260px] w-[260px] items-center justify-center rounded-lg border border-dashed border-border text-center text-sm text-muted-foreground">
              Aguardando QR Code...
            </div>
          )}
          <p className="text-center text-xs text-muted-foreground">{info}</p>
          <p className="text-center text-[11px] text-muted-foreground">
            Atualizando a cada 3s · Sessão {sessionId}
            {statusStr ? ` · status: ${statusStr}` : ""}
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
