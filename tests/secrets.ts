/** Shapes of keys that must never be in the repository or in anything the browser downloads. */
export const SECRET_SHAPES: readonly [name: string, shape: RegExp][] = [
  ["Supabase secret key", /sb_secret_[A-Za-z0-9_-]{20,}/],
  ["signed token (JWT)", /eyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{20,}/],
  ["private key", /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ["Razorpay live key", /rzp_live_[A-Za-z0-9]{10,}/],
  ["AWS access key", /AKIA[0-9A-Z]{16}/],
  ["GitHub token", /gh[pousr]_[A-Za-z0-9]{30,}/],
  ["Google API key", /AIza[0-9A-Za-z_-]{35}/],
];

export const findSecrets = (text: string) => SECRET_SHAPES.filter(([, shape]) => shape.test(text)).map(([name]) => name);
