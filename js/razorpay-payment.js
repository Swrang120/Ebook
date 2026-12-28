/* EBOOK LEARN — Upgraded Premium India Razorpay Checkout Core */
(function () {
  "use strict";
  let dependencies = { getClient: () => null, getUser: async () => null };

  function loadRazorpaySdk() {
    if (window.Razorpay) return Promise.resolve(window.Razorpay);
    if (window.razorpaySdkPromise) return window.razorpaySdkPromise;
    window.razorpaySdkPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () =>
        window.Razorpay
          ? resolve(window.Razorpay)
          : reject(new Error("Razorpay checkout could not start."));
      script.onerror = () =>
        reject(new Error("Network error: Razorpay SDK failed to load."));
      document.head.appendChild(script);
    });
    return window.razorpaySdkPromise;
  }

  async function startRazorpayCheckout(purpose, details, feedback, button, onPaid) {
    const client = dependencies.getClient(),
      user = await dependencies.getUser();
    if (!client || !user) throw new Error("Please sign in again.");

    const originalHTML = button?.innerHTML || "Pay Securely via Razorpay";
    if (button) {
      button.disabled = true;
      button.innerHTML = `<span class="rzp-spinner"></span> Opening Razorpay Secure...`;
    }
    if (feedback) feedback.textContent = "";

    try {
      const { data: order, error } = await client.functions.invoke("razorpay-checkout", {
        body: { action: "create_order", purpose, ...details }
      });

      if (error) {
        let detail = error.message || "Could not create payment order.";
        try {
          const response = error.context;
          if (response && typeof response.json === "function") {
            const body = await response.clone().json();
            if (body?.error) detail = body.error;
          }
        } catch {}
        throw new Error(detail);
      }

      if (!order?.keyId || !order?.orderId) {
        throw new Error(order?.error || "Secure payment order was not created.");
      }

      const RazorpayCheckout = await loadRazorpaySdk();

      return await new Promise((resolve, reject) => {
        let settled = false;

        const finish = async (response) => {
          if (settled) return;
          settled = true;
          try {
            if (button) button.innerHTML = `<span class="rzp-spinner"></span> Verifying Payment...`;
            const { data: verified, error: verifyError } = await client.functions.invoke(
              "razorpay-checkout",
              {
                body: {
                  action: "verify_payment",
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_signature: response.razorpay_signature
                }
              }
            );

            if (verifyError) {
              let detail = verifyError.message || "Payment verification failed.";
              try {
                const response = verifyError.context;
                if (response && typeof response.json === "function") {
                  const body = await response.clone().json();
                  if (body?.error) detail = body.error;
                }
              } catch {}
              throw new Error(detail);
            }

            if (!verified?.ok) {
              throw new Error(verified?.error || "Payment not verified. Access remains locked.");
            }

            if (feedback) feedback.textContent = "Payment verified! Unlocking your content...";
            if (typeof onPaid === "function") await onPaid(verified);
            resolve(verified);
          } catch (error) {
            if (feedback) feedback.textContent = error.message || "Verification failed.";
            reject(error);
          } finally {
            if (button) {
              button.disabled = false;
              button.innerHTML = originalHTML;
            }
          }
        };

        const checkout = new RazorpayCheckout({
          key: order.keyId,
          amount: order.amount,
          currency: order.currency,
          order_id: order.orderId,
          name: "EBOOK LEARN",
          description: order.description || "Instant Digital Library Access",
          image: "https://ebooklearn.us.cc/ebook-marketplace-logo.png",
          prefill: (() => {
            const metadata = user.user_metadata || {},
              identity = user.identities?.[0]?.identity_data || {};
            const name = String(metadata.full_name || metadata.name || identity.full_name || "").trim().slice(0, 80);
            const rawContact = String(metadata.mobile || metadata.phone || user.phone || "").replace(/[^0-9]/g, "");
            const contact = /^(?:91)?[6-9][0-9]{9}$/.test(rawContact) ? rawContact : "";
            return { name, email: user.email || "", ...(contact ? { contact } : {}) };
          })(),
          theme: {
            color: "#1e1b4b", // Luxury Deep Midnight Indigo
            backdrop_color: "rgba(9, 11, 24, 0.85)"
          },
          config: {
            display: {
              blocks: {
                upi_block: {
                  name: "Pay via UPI App or Scan QR",
                  instruments: [{ method: "upi" }]
                },
                other_block: {
                  name: "Cards, Netbanking & Wallets",
                  instruments: [{ method: "card" }, { method: "netbanking" }, { method: "wallet" }]
                }
              },
              sequence: ["block.upi_block", "block.other_block"],
              preferences: { show_default_blocks: false }
            }
          },
          handler: finish,
          modal: {
            confirm_close: true,
            animation: true,
            ondismiss: () => {
              if (!settled) {
                settled = true;
                if (button) {
                  button.disabled = false;
                  button.innerHTML = originalHTML;
                }
                if (feedback) feedback.textContent = "Payment cancelled. No charges were made.";
                resolve(null);
              }
            }
          }
        });

        checkout.on("payment.failed", (event) => {
          if (settled) return;
          settled = true;
          if (feedback) feedback.textContent = event?.error?.description || "Payment failed. Please retry.";
          if (button) {
            button.disabled = false;
            button.innerHTML = originalHTML;
          }
          resolve(null);
        });

        checkout.open();
      });
    } catch (error) {
      if (button) {
        button.disabled = false;
        button.innerHTML = originalHTML;
      }
      if (feedback) feedback.textContent = error.message || "Razorpay checkout could not start.";
      throw error;
    }
  }

  function configure(next) {
    dependencies = { ...dependencies, ...(next || {}) };
  }
  window.EbookRazorpayPayment = { configure, loadSdk: loadRazorpaySdk, start: startRazorpayCheckout };
})();
