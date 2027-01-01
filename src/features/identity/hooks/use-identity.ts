import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ResetForm, SignInForm, SignUpForm } from "../schemas/identity";
import { newRecoveryCodes, openEmailLink, readTwoStep, removeAuthenticator, requestReset, revokeSessions, setPassword, signIn, signOut, signUp, startSetup, verifyCode, verifyRecoveryCode } from "../services/identity";
import { readMyAddress, readMyName, saveMyAddress, saveMyName } from "../services/profile";

export const useSignIn = () => useMutation({ mutationFn: (input: SignInForm & { captchaToken?: string }) => signIn({ email: input.email, password: input.password }, input.captchaToken) });
export const useSignUp = () => useMutation({ mutationFn: ({ captchaToken, ...form }: SignUpForm & { captchaToken?: string }) => signUp(form, captchaToken) });
export const useResetRequest = () => useMutation({ mutationFn: (input: ResetForm & { captchaToken?: string }) => requestReset(input.email, input.captchaToken) });
export const useConfirmLink = () => useMutation({ mutationFn: (link: { tokenHash: string; type: "email" | "recovery" }) => openEmailLink(link.tokenHash, link.type) });
export const useSetPassword = () => useMutation({ mutationFn: setPassword });
export const useSignOut = () => useMutation({ mutationFn: signOut });

export const useTwoStep = () => useQuery({ queryKey: ["identity", "two-step"], queryFn: readTwoStep, retry: false });
export const useStartSetup = () => useMutation({ mutationFn: startSetup });
export const useNewRecoveryCodes = () => useMutation({ mutationFn: newRecoveryCodes });
export const useVerifyCode = () => useMutation({ mutationFn: (input: { factorId: string; code: string }) => verifyCode(input.factorId, input.code) });
export const useVerifyRecoveryCode = () => useMutation({ mutationFn: verifyRecoveryCode });
export function useRemoveAuthenticator() {
  const client = useQueryClient();
  return useMutation({ mutationFn: removeAuthenticator, onSuccess: () => client.invalidateQueries({ queryKey: ["identity", "two-step"] }) });
}
export const useRevokeSessions = () => useMutation({ mutationFn: revokeSessions });
export const useMyName = () => useQuery({ queryKey: ["identity", "name"], queryFn: readMyName });
export function useSaveName() {
  const client = useQueryClient();
  return useMutation({ mutationFn: saveMyName, onSuccess: () => client.invalidateQueries({ queryKey: ["identity", "name"] }) });
}
export const useCreatorAddress = () => useQuery({ queryKey: ["identity", "address"], queryFn: readMyAddress });
export function useSetCreatorAddress() {
  const client = useQueryClient();
  return useMutation({ mutationFn: saveMyAddress, onSuccess: () => client.invalidateQueries({ queryKey: ["identity", "address"] }) });
}
