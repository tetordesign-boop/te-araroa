// Linking the networks: his Buffer key, pasted once, kept on this phone. No account, no password (Ewan's choice).

import { useEffect, useState } from "preact/hooks";
import { errText } from "../db";
import { netName, NETS } from "../publish/model";
import { account, refresh, setAccount } from "../publish/reels";
import { kept, server } from "../publish/server";
import { go, say } from "../store";
import { Icon } from "./bits";

export function Accounts() {
  const [key, setKey] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const a = account.value, on = !!kept.value && !!a?.connected;
  useEffect(() => { if (kept.value) void refresh(); }, []);
  const doing = async (f: () => Promise<void>) => { setBusy(true); setError(""); try { await f(); } catch (e) { setError(errText(e)); } finally { setBusy(false); } };

  return (
    <div class="rv">
      <header class="bar-top">
        <button type="button" class="iconbtn" aria-label="Retour" onClick={() => go({ name: "publish" })}><Icon name="back" /></button>
        <h1 class="title-input">Mes réseaux</h1>
      </header>
      {error && <p class="rv__warn is-bad" role="alert">{error}</p>}

      {on ? (
        <section class="rv__box is-done">
          <h2>Tes réseaux</h2>
          {NETS.map((n) => {
            const c = a!.channels.find((x) => x.net === n.id);
            return <p key={n.id} class={`acc${c ? (c.ok ? " is-ok" : " is-bad") : ""}`}><strong>{netName(n.id)}</strong><span>{c ? (c.ok ? c.name : "déconnecté : reconnecte-le dans Buffer") : "pas ajouté dans Buffer"}</span></p>;
          })}
          <div class="row">
            <button type="button" class="btn btn--small" disabled={busy} onClick={() => void doing(async () => { setAccount(await server.state()); say("À jour"); })}>Vérifier</button>
            <button type="button" class="btn btn--small btn--danger" disabled={busy} onClick={() => { if (confirm("Oublier la clé Buffer ? Les posts déjà programmés partiront quand même.")) { server.forget(); setAccount(null); } }}>Oublier la clé</button>
          </div>
        </section>
      ) : (
        <>
          <section class="rv__box">
            <h2>Ta clé Buffer</h2>
            <form class="rv__form" onSubmit={(e) => { e.preventDefault(); void doing(async () => { const s = await server.key(key.trim()); setKey(""); setAccount(s); say(s.channels.length ? "Tes réseaux sont connectés" : "Clé acceptée : ajoute maintenant tes réseaux dans Buffer", 5000); }); }}>
              <input class="input" type="password" autocomplete="off" placeholder="Colle-la ici" aria-label="Clé Buffer" value={key} onInput={(e) => setKey((e.target as HTMLInputElement).value)} />
              <button type="submit" class="btn btn--primary" disabled={busy || key.trim().length < 12}>{busy ? "Vérification…" : "Enregistrer la clé"}</button>
            </form>
            <p class="hint">Une seule fois. Elle reste dans ce téléphone.</p>
          </section>
          <section class="rv__box">
            <h2>Pas encore de clé ?</h2>
            <ol class="rv__steps">
              <li>Crée un compte gratuit sur <a href="https://buffer.com" target="_blank" rel="noreferrer">buffer.com</a>.</li>
              <li>Ajoutes-y TikTok, Instagram (compte professionnel ou créateur) et ta page Facebook. Trois réseaux sont gratuits.</li>
              <li>Dans <a href="https://publish.buffer.com/settings/api" target="_blank" rel="noreferrer">Réglages, API</a>, crée une clé avec toutes les permissions, pour un an.</li>
            </ol>
          </section>
        </>
      )}
    </div>
  );
}
