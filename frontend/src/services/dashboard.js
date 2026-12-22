import api from './api'

export const getDashboardData = async () => {
  const [
    invoices,
    payments,
    discrepancies,
    reconciliations,
    approvals,
    notifications,
  ] = await Promise.all([
    api.get('/invoices/'),
    api.get('/payments/'),
    api.get('/discrepancies/'),
    api.get('/reconciliations/'),
    api.get('/approvals/'),
    api.get('/notifications/'),
  ])

  return {
    invoices: invoices.data,
    payments: payments.data,
    discrepancies: discrepancies.data,
    reconciliations: reconciliations.data,
    approvals: approvals.data,
    notifications: notifications.data,
  }
}