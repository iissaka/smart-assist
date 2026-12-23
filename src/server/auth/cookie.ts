import { config } from "../config";

/** Secure dès que l'URL publique est en HTTPS. En local (http://localhost), certains navigateurs refuseraient sinon le cookie. */
export const cookieSecure = () => config.appUrl?.startsWith("https://") ?? false;
