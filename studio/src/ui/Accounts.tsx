// Linking the networks: his Carnet sign-in (the server only listens to him), then his Buffer key, typed once and kept on
// the server, never on the phone.

import { useEffect, useState } from "preact/hooks";
import { errText } from "../db";
import { netName, NETS } from "../publish/model";
import { account, refresh, setAccount } from "../publish/reels";
import { server, session, signIn, signOut } from "../publish/server";
import { go, say } from "../store";
import { Icon } from "./bits";

export function Accounts() {
  const [mail, setMail] = useState(""), [pass, setPass] = useState(""), [key, setKey] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const inside = !!session.value, a = account.value, on = inside && !!a?.connected;
  useEffect(() => { if (inside) void refresh(); }, []);
  const doing = async (f: () => Promise<void>) => { setBusy(true); setError(""); try { await f(); } catch (e) { setError(errText(e)); } finally { setBusy(false); } };

  return (
    <div class="rv">
      <header class="bar-top">
        <button type="button" class="iconbtn" aria-label="Retour" onClick={() => go({ name: "publish" })}><Icon name="back" /></button>
        <h1 class="title-input">Mes réseaux</h1>
      </header>
      {error && <p class="rv__warn is-bad" role="alert">{error}</p>}

      <section class={`rv__box${inside ? " is-done" : ""}`}>
        <h2>1. Ton compte du Carnet</h2>
        {inside ? (
          <div class="row"><p class="hint">Connecté.</p><button type="button" class="link" onClick={() => { signOut(); setAccount(null); }}>Se déconnecter</button></div>
        ) : (
          <form class="rv__form" onSubmit={(e) => { e.preventDefault(); void doing(async () => { await signIn(mail, pass); setPass(""); setAccount(await server.state()); }); }}>
            <input class="input" type="email" autocomplete="username" placeholder="E-mail" aria-label="E-mail" value={mail} onInput={(e) => setMail((e.target as HTMLInputElement).value)} />
            <input class="input" type="password" autocomplete="current-password" placeholder="Mot de passe" aria-label="Mot de passe" value={pass} onInput={(e) => setPass((e.target as HTMLInputElement).value)} />
            <button type="submit" class="btn btn--primary" disabled={busy || !mail || !pass}>{busy ? "Connexion…" : "Se connecter"}</button>
          </form>
        )}
      </section>

      <section class={`rv__box${on ? " is-done" : ""}`}>
        <h2>2. Buffer, qui publie pour toi</h2>
        {!on && <p class="hint">Sans lui, tu peux toujours programmer dans chaque appli depuis la page du réel.</p>}
        {on ? (
          <>
            {NETS.map((n) => {
              const c = a!.channels.find((x) => x.net === n.id);
              return <p key={n.id} class={`acc${c ? (c.ok ? " is-ok" : " is-bad") : ""}`}><strong>{netName(n.id)}</strong><span>{c ? (c.ok ? c.name : "déconnecté : reconnecte-le dans Buffer") : "pas ajouté dans Buffer"}</span></p>;
            })}
            <div class="row">
              <button type="button" class="btn btn--small" disabled={busy} onClick={() => void doing(async () => { setAccount(await server.state()); say("À jour"); })}>Vérifier</button>
              <button type="button" class="btn btn--small btn--danger" disabled={busy} onClick={() => { if (confirm("Oublier la clé Buffer ? Les posts déjà programmés partiront quand même.")) void doing(async () => { setAccount(await server.forget()); }); }}>Oublier la clé</button>
            </div>
          </>
        ) : (
          <>
            <ol class="rv__steps">
              <li>Crée un compte gratuit sur <a href="https://buffer.com" target="_blank" rel="noreferrer">buffer.com</a>.</li>
              <li>Ajoutes-y TikTok, Instagram (compte professionnel ou créateur) et ta page Facebook. Trois réseaux sont gratuits.</li>
              <li>Dans <a href="https://publish.buffer.com/settings/api" target="_blank" rel="noreferrer">Réglages, API</a>, crée une clé avec toutes les permissions, pour un an, et colle-la ici.</li>
            </ol>
            <form class="rv__form" onSubmit={(e) => { e.preventDefault(); void doing(async () => { const s = await server.key(key.trim()); setKey(""); setAccount(s); say(s.channels.length ? "Tes réseaux sont connectés" : "Clé acceptée : ajoute maintenant tes réseaux dans Buffer", 5000); }); }}>
              <input class="input" type="password" autocomplete="off" placeholder="Clé Buffer" aria-label="Clé Buffer" value={key} disabled={!inside} onInput={(e) => setKey((e.target as HTMLInputElement).value)} />
              <button type="submit" class="btn btn--primary" disabled={busy || !inside || key.trim().length < 12}>{busy ? "Vérification…" : "Enregistrer la clé"}</button>
            </form>
            <p class="hint">{inside ? "La clé part sur ton serveur et n'en ressort pas." : "Connecte-toi d'abord au-dessus."}</p>
          </>
        )}
      </section>
    </div>
  );
}
