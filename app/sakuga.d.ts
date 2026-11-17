import "react";

type Sakuga<Own = object> = React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & Own;

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "sakuga-toggle": Sakuga<{ label?: string; checked?: string; disabled?: string; name?: string }>;
      "sakuga-checkbox": Sakuga<{ checked?: string; disabled?: string; name?: string }>;
      "sakuga-tabs": Sakuga<{ label?: string; selected?: string }>;
      "sakuga-input": Sakuga<{ label?: string; placeholder?: string; name?: string }>;
      "sakuga-slider": Sakuga<{ label?: string; min?: string; max?: string; step?: string; value?: string; unit?: string; name?: string }>;
      "sakuga-progress": Sakuga<{ label?: string; value?: string; "done-label"?: string }>;
      "sakuga-tooltip": Sakuga<{ text?: string }>;
      "sakuga-toast": Sakuga<{ message?: string; duration?: string }>;
      "sakuga-radio": Sakuga<{ label?: string; name?: string }>;
    }
  }
}
