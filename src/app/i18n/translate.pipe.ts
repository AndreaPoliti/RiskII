import { Pipe, PipeTransform } from '@angular/core';
import { MessageKey, MessageParams, translate } from './translate';

/** Renders a catalog message in a template: `{{ 'lobby.title' | translate }}`. */
@Pipe({ name: 'translate' })
export class TranslatePipe implements PipeTransform {
  transform(key: MessageKey, params?: MessageParams): string {
    return translate(key, params);
  }
}
