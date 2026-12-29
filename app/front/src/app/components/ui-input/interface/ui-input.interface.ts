export type UiInputType =
  | 'text'
  | 'password'
  | 'email'
  | 'number'
  | 'search'
  | 'color'
  | 'url'
  | 'date'
  | 'tel';

export type UiInputState = 'default' | 'error' | 'warn' | 'success';
