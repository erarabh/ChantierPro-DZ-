import React from 'react';
import type { SupabaseDebugError } from '../lib/supabase';

interface SupabaseErrorDebugProps {
  debug: SupabaseDebugError | null;
}

export const SupabaseErrorDebug: React.FC<SupabaseErrorDebugProps> = ({ debug }) => {
  if (!debug) return null;

  return (
    <details
      open
      dir="ltr"
      className="mt-2 rounded-lg bg-red-950/5 border border-red-200/80 p-2.5 text-left text-[11px] font-mono text-red-900 space-y-1 break-all"
    >
      <summary className="cursor-pointer font-bold text-red-800 select-none">
        Debug réseau (erreur uniquement)
      </summary>
      <div className="pt-1 space-y-1 leading-snug">
        <div>
          <span className="font-bold">VITE_SUPABASE_URL :</span>{' '}
          {debug.viteSupabaseUrlDefined
            ? `OK (${debug.viteSupabaseUrl})`
            : 'NON DÉFINIE'}
        </div>
        <div>
          <span className="font-bold">Méthode :</span> {debug.method}
        </div>
        <div>
          <span className="font-bold">Target URL :</span> {debug.targetUrl}
        </div>
        <div>
          <span className="font-bold">Statut HTTP :</span>{' '}
          {debug.httpStatus !== null
            ? `${debug.httpStatus}${debug.statusText ? ` ${debug.statusText}` : ''}`
            : 'Aucun (erreur réseau / CORS / DNS)'}
        </div>
        <div>
          <span className="font-bold">err.message :</span> {debug.rawMessage}
        </div>
        {debug.rawCause && (
          <div>
            <span className="font-bold">err.cause :</span> {debug.rawCause}
          </div>
        )}
      </div>
    </details>
  );
};
