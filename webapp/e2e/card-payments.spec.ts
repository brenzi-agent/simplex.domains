import { type APIRequestContext, expect, type Page } from "@playwright/test"
import { control, MOCK, onStep, payButton, search, test, toReview, uniqueLabel } from "./helpers.ts"

const methods = (page: Page) => onStep(page).getByRole("radiogroup", { name: "Pay with" }).getByRole("radio")
const UNAVAILABLE = "Card is unavailable right now. Please choose another way to pay."

async function mockNow(request: APIRequestContext): Promise<number> {
  const res = await request.get(`${MOCK}/api/config`)
  return Math.floor(Date.parse(res.headers()["date"]) / 1000)
}

test.afterEach(async ({ request }) => {
  await control(request, "card-payments", { on: true })
  await control(request, "waiting-closed", { closedBy: "cancelled" })
  await control(request, "sale", { sale: null })
})

test("without card payments, Check your order offers Bitcoin and Monero, a checkout that chose Card opening with Bitcoin", async ({ page, request }) => {
  await search(page, uniqueLabel("nocard"))
  await toReview(page)
  await expect(methods(page)).toHaveText(["Card", "Bitcoin", "Monero"])
  await onStep(page).getByRole("radio", { name: "Card" }).click()
  await control(request, "card-payments", { on: false })
  await page.reload()
  await expect(methods(page)).toHaveText(["Bitcoin", "Monero"])
  await expect(onStep(page).getByRole("radio", { name: "Bitcoin" })).toBeChecked()
  await payButton(page).click()
  await page.waitForURL(/\?order=/)
  await expect(onStep(page).getByRole("heading", { name: "Pay with Bitcoin" })).toBeVisible()
})

test("a card order from a page loaded while card payments were on is refused, and the page pays with Bitcoin", async ({ page, request }) => {
  await search(page, uniqueLabel("cardoff"))
  await toReview(page)
  await onStep(page).getByRole("radio", { name: "Card" }).click()
  await control(request, "card-payments", { on: false })
  await payButton(page).click()
  await expect(onStep(page).getByText(UNAVAILABLE)).toBeVisible()
  await expect(onStep(page).getByRole("radio", { name: "Bitcoin" })).toBeChecked()
  await payButton(page).click()
  await page.waitForURL(/\?order=/)
  await expect(onStep(page).getByRole("heading", { name: "Pay with Bitcoin" })).toBeVisible()
})

test("a card order waiting as card payments go off says that Card is unavailable in place of its place, which Bitcoin chosen brings back", async ({ page, request }) => {
  await control(request, "sale", { start: await mockNow(request) + 3600, presaleHours: 24, saleOn: true, tokens: {} })
  await search(page, uniqueLabel("cardq"))
  await toReview(page)
  await onStep(page).getByRole("radio", { name: "Card" }).click()
  await payButton(page).click()
  await page.waitForURL(/\?registration=/)
  await expect(onStep(page).getByRole("radio", { name: "Card" })).toBeChecked()
  const place = await onStep(page).getByText(/^Your order: \d+ of \d+$/).textContent()
  await control(request, "card-payments", { on: false })
  await page.reload()
  await expect(onStep(page).getByText(UNAVAILABLE)).toBeVisible()
  await expect(onStep(page).getByText(/^Your order: \d+ of \d+$/)).toHaveCount(0)
  await expect(methods(page)).toHaveText(["Bitcoin", "Monero"])
  await onStep(page).getByRole("radio", { name: "Bitcoin" }).click()
  await expect(onStep(page).getByRole("radio", { name: "Bitcoin" })).toBeChecked()
  await expect(onStep(page).getByText(UNAVAILABLE)).toHaveCount(0)
  await expect(onStep(page).getByText(place!, { exact: true })).toBeVisible()
})

test("without card payments, a waiting order's page offers Bitcoin and Monero", async ({ page, request }) => {
  await control(request, "card-payments", { on: false })
  await control(request, "sale", { start: await mockNow(request) + 3600, presaleHours: 24, saleOn: true, tokens: {} })
  await search(page, uniqueLabel("nocardq"))
  await toReview(page)
  await payButton(page).click()
  await page.waitForURL(/\?registration=/)
  await expect(methods(page)).toHaveText(["Bitcoin", "Monero"])
  await expect(onStep(page).getByRole("radio", { name: "Bitcoin" })).toBeChecked()
})
