import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { apiRequest } from "./api";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Where the checkout page sends the browser tab back to (the app's deep link).
export const payReturnUrl = (path) => Linking.createURL(path);

// Opens the server's hosted checkout page (Razorpay Checkout: UPI, cards, net banking, wallets) in an in-app
// browser tab. It closes when the page sends the phone back to the app, or when the user closes it.
export function openCheckout(checkoutUrl, returnUrl) {
  return WebBrowser.openAuthSessionAsync(checkoutUrl, returnUrl);
}

// Asks the server to confirm a payment; a payment that is still settling gets one more check.
export async function confirmWithServer(verify) {
  let result = await verify();
  if (result.status === "created") {
    await wait(2500);
    result = await verify();
  }
  return result;
}

// Runs an online payment the server already created (booking or order) and asks the server to confirm it.
// The phone's result is never trusted: the server checks with Razorpay. Returns the server's verify answer
// ({ status, message, booking | order }).
export async function completeOnlinePayment({ token, checkout, returnUrl }) {
  await openCheckout(checkout.checkoutUrl, returnUrl);
  return confirmWithServer(() => apiRequest("/collections/verify", { method: "POST", token, body: { orderId: checkout.orderId } }));
}

export const paymentMessage = (result) =>
  result.status === "created" ? "Payment not completed. If money was taken, it's confirmed automatically in a few minutes." : result.message;
