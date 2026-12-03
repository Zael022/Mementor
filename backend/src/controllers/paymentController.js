import * as gateway from '../payments/simulatedGateway.js';
import * as payments from '../services/paymentService.js';

// Parte J3: pagos del catálogo, webhooks del proveedor y la pasarela de pruebas.
export const checkout = async (req, res) => res.status(201).json({ data: await payments.checkout(req.user, req.params.listingId) });
export const webhook = async (req, res) => res.json({ data: await payments.handleWebhook(req.params.provider, req.rawBody ?? '', req.get('x-mentor-signature')) });
export const mine = async (req, res) => res.json({ data: await payments.myPayments(req.user) });
export const detail = async (req, res) => res.json({ data: await payments.getPayment(req.user, req.params.paymentId) });
export const receipt = async (req, res) => res.json({ data: await payments.receipt(req.user, req.params.paymentId) });
export const requestRefund = async (req, res) => res.status(201).json({ data: await payments.requestRefund(req.user, req.params.paymentId, req.body.reason) });
export const sales = async (req, res) => res.json({ data: await payments.institutionSales(req.user, req.validQuery) });
export const decideRefund = async (req, res) => res.json({ data: await payments.decideRefund(req.user, req.params.requestId, req.body) });
export const gatewaySession = async (req, res) => res.json({ data: await gateway.getSession(req.params.reference) });
export const gatewayPay = async (req, res) => res.json({ data: await gateway.pay(req.params.reference, req.body.cardNumber) });
