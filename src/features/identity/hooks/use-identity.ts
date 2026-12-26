import { useMutation } from "@tanstack/react-query";
import type { ResetForm, SignInForm, SignUpForm } from "../schemas/identity";
import { requestReset, setPassword, signIn, signOut, signUp, openEmailLink } from "../services/identity";

export const useSignIn = () => useMutation({ mutationFn: (input: SignInForm & { captchaToken?: string }) => signIn({ email: input.email, password: input.password }, input.captchaToken) });
export const useSignUp = () => useMutation({ mutationFn: ({ captchaToken, ...form }: SignUpForm & { captchaToken?: string }) => signUp(form, captchaToken) });
export const useResetRequest = () => useMutation({ mutationFn: (input: ResetForm & { captchaToken?: string }) => requestReset(input.email, input.captchaToken) });
export const useConfirmLink = () => useMutation({ mutationFn: (link: { tokenHash: string; type: "email" | "recovery" }) => openEmailLink(link.tokenHash, link.type) });
export const useSetPassword = () => useMutation({ mutationFn: setPassword });
export const useSignOut = () => useMutation({ mutationFn: signOut });
