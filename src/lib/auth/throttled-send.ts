// #56: the magic-link throttle sits in the provider's sendVerificationRequest
// because Auth.js calls it for every send (its own route, JSON or form, and
// our server actions), only after the CSRF check, and with the address it has
// already normalised. Everything around it stays Auth.js's own response, so a
// throttled request can't be told apart from a sent one.
type LinkEmail = { to: string; url: string };
type SendParams = { identifier: string; url: string; request: Request };

export function withLinkThrottle(
  send: (email: LinkEmail) => Promise<void>,
  mayEmailLink: (email: string, headers: Headers) => Promise<boolean>,
) {
  return async ({ identifier, url, request }: SendParams): Promise<void> => {
    if (!(await mayEmailLink(identifier, request.headers))) {
      // No address in the log: it would show who is being targeted.
      console.warn("magic link throttled");
      return;
    }
    await send({ to: identifier, url });
  };
}
