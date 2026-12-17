import type { Space } from "@nemo/shared";
export type Ctx = {
  s: Space;
  save: (s: Space) => Promise<boolean>;
  demo: boolean;
  logout: () => void;
  edit: (value: boolean) => void;
};
