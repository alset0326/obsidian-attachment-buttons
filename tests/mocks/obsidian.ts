// Minimal runtime stand-ins for the pieces of the obsidian API that
// unit-tested modules import. Vitest aliases the "obsidian" module here.
export function setIcon(el: HTMLElement, iconId: string): void {
  el.dataset.icon = iconId;
}

export const Keymap = {
  isModEvent: (_evt?: unknown): boolean => false,
};

export class Menu {
  showAtMouseEvent(_evt: MouseEvent): this {
    return this;
  }
}

export class PluginSettingTab {
  containerEl: HTMLElement = document.createElement("div");
  constructor(_app: unknown, _plugin: unknown) {}
}

export class Setting {
  constructor(_containerEl: HTMLElement) {}
  setName(_n: string): this {
    return this;
  }
  setDesc(_d: string): this {
    return this;
  }
  addTextArea(_cb: (t: unknown) => unknown): this {
    return this;
  }
  addToggle(_cb: (t: unknown) => unknown): this {
    return this;
  }
  addDropdown(_cb: (d: unknown) => unknown): this {
    return this;
  }
  addExtraButton(_cb: (b: unknown) => unknown): this {
    return this;
  }
}
