// Permissões da UI baseadas em GET /me (papel + plano + recursos).
// Fonte única de verdade: usuario.recursos retornado pelo backend em /me.

import { useEffect, useState } from "react";
import { fetchMe, type MeInfo, type MeRecursos, type MeLimites } from "@/lib/me";
import { getUsuarioInfoSync } from "@/lib/usuario";

export interface Permissoes {
  carregando: boolean;
  isAdminMaster: boolean;
  papel: string;
  plano: string;
  recursos: MeRecursos;
  limites: MeLimites;
  me: MeInfo | null;
  can: {
    admin: boolean;
    configuracoesGlobais: boolean;
    cuponsIA: boolean;
    integracoes: boolean;
    campanhas: boolean;
    mensageiro: boolean;
    analytics: boolean;
    marketplaces: boolean;
  };
}

function isAdminPapel(papel?: string): boolean {
  if (!papel) return false;
  return /admin[_\s-]?master|adminmaster|^admin$|master/i.test(papel);
}

export function usePermissoes(): Permissoes {
  const [me, setMe] = useState<MeInfo | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancel = false;

    const carregarPermissoes = async () => {
      setLoading(true);
      const info = await fetchMe();
      if (cancel) return;
      setMe(info);

      console.log("[Diagnóstico Campanhas][usePermissoes]", {
        planoAtualCarregado: info?.plano,
        papelRecebido: info?.papel,
        recursosRecebidosMe: info?.recursos,
        recursosCampanhasMe: info?.recursos?.campanhas,
      });
      if (!cancel) setLoading(false);
    };

    carregarPermissoes();
    window.addEventListener("optimus:planos-atualizados", carregarPermissoes);
    window.addEventListener("focus", carregarPermissoes);

    return () => {
      cancel = true;
      window.removeEventListener("optimus:planos-atualizados", carregarPermissoes);
      window.removeEventListener("focus", carregarPermissoes);
    };
  }, []);

  const fallback = getUsuarioInfoSync();
  const papel = me?.papel ?? (fallback.isAdminMaster ? "admin_master" : "user");
  const isAdminMaster = isAdminPapel(papel) || fallback.isAdminMaster;
  const plano = me?.plano ?? fallback.plano ?? "free";
  const recursos: MeRecursos = me?.recursos ?? {};
  const limites: MeLimites = me?.limites ?? {};

  const flag = (v: any) => v === true;

  return {
    carregando: loading,
    isAdminMaster,
    papel,
    plano,
    recursos,
    limites,
    me,
    can: {
      admin: isAdminMaster,
      configuracoesGlobais: isAdminMaster,
      cuponsIA: isAdminMaster || flag(recursos.cupomInteligente),
      integracoes: isAdminMaster || flag(recursos.integracoes) || flag(recursos.linkOptimus),
      campanhas: isAdminMaster || flag(recursos.campanhas),
      mensageiro: isAdminMaster || flag(recursos.mensageiro),
      analytics: isAdminMaster || flag(recursos.analytics),
      marketplaces: isAdminMaster,
    },
  };
}



