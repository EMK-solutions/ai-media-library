import type { StateCreator } from "zustand";
import type { SidebarSection } from "../types";

export interface SidebarSlice {
  sidebarActiveSection: SidebarSection | null;

  setSidebarActiveSection: (section: SidebarSection | null) => void;
}

export const createSidebarSlice: StateCreator<SidebarSlice, [["zustand/immer", never]]> = (set) => ({
  sidebarActiveSection: null,

  setSidebarActiveSection: (section) =>
    set((state) => {
      state.sidebarActiveSection = section;
    }),
});
