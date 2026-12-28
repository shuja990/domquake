import type { Page } from '@playwright/test';

export class ShopPage {
  constructor(readonly page: Page) {}
  readonly email = this.page.getByLabel('Email');
  async subscribe(address: string) {
    await this.email.fill(address);
    await this.page.locator('.newsletter button').click();
  }
}
