import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class UiToolCallCardService {
  highlightJson(obj: Record<string, unknown>): string {
    const json = JSON.stringify(obj, null, 2)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    return json.replace(
      /("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?)/g,
      (match) => {
        let cls = 'tok-num';
        if (/^"/.test(match)) cls = /:$/.test(match) ? 'tok-key' : 'tok-str';
        else if (/true|false/.test(match)) cls = 'tok-bool';
        else if (/null/.test(match)) cls = 'tok-null';
        return `<span class="${cls}">${match}</span>`;
      },
    );
  }
}
