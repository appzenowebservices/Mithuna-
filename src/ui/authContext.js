import { createContext, useContext } from "react";

export const AuthContext = createContext({ requestSignOut: () => {} });

export function useAuth() {
  return useContext(AuthContext);
}
