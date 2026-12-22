
const listeners = new Map()

const connections = {
  invoices: [
    'payments',
    'goodsReceipts',
    'reconciliation',
    'aiInvoiceUnderstanding',
    'fraudDetection',
    'riskAssessment',
    'aiInvestigation',
    'aiAnomalyDetection',
    'financialAssistant',
    'dashboard',
  ],

  suppliers: [
    'invoices',
    'purchaseOrders',
    'goodsReceipts',
    'fraudDetection',
    'riskAssessment',
    'aiInvestigation',
    'aiAnomalyDetection',
    'financialAssistant',
    'dashboard',
  ],

  purchaseOrders: [
    'invoices',
    'goodsReceipts',
    'riskAssessment',
    'aiInvestigation',
    'aiAnomalyDetection',
    'financialAssistant',
    'dashboard',
  ],

  goodsReceipts: [
    'purchaseOrders',
    'invoices',
    'payments',
    'reconciliation',
    'fraudDetection',
    'riskAssessment',
    'aiInvestigation',
    'aiAnomalyDetection',
    'financialAssistant',
    'dashboard',
  ],

  reconciliation: [
    'invoices',
    'payments',
    'fraudDetection',
    'riskAssessment',
    'aiInvestigation',
    'aiAnomalyDetection',
    'financialAssistant',
    'dashboard',
  ],

  payments: [
    'invoices',
    'goodsReceipts',
    'reconciliation',
    'fraudDetection',
    'riskAssessment',
    'aiInvestigation',
    'aiAnomalyDetection',
    'financialAssistant',
    'dashboard',
  ],

  documents: [
    'aiInvoiceUnderstanding',
    'invoices',
    'fraudDetection',
    'riskAssessment',
    'aiInvestigation',
    'aiAnomalyDetection',
    'financialAssistant',
    'dashboard',
  ],

  fraudDetection: [
    'riskAssessment',
    'aiInvestigation',
    'aiAnomalyDetection',
    'financialAssistant',
  ],

  riskAssessment: [
    'fraudDetection',
    'aiInvestigation',
    'aiAnomalyDetection',
    'financialAssistant',
  ],

  aiInvestigation: [
    'fraudDetection',
    'riskAssessment',
    'aiAnomalyDetection',
    'financialAssistant',
  ],

  aiAnomalyDetection: [
    'fraudDetection',
    'riskAssessment',
    'aiInvestigation',
    'financialAssistant',
  ],

  financialAssistant: [
    'invoices',
    'suppliers',
    'purchaseOrders',
    'goodsReceipts',
    'payments',
    'reconciliation',
    'fraudDetection',
    'riskAssessment',
    'aiInvestigation',
    'aiAnomalyDetection',
    'dashboard',
  ],
}

export const subscribeFinancialUpdates = (module, callback) => {
  if (!listeners.has(module)) {
    listeners.set(module, new Set())
  }

  listeners.get(module).add(callback)

  return () => {
    listeners.get(module)?.delete(callback)

    if (listeners.get(module)?.size === 0) {
      listeners.delete(module)
    }
  }
}

export const notifyFinancialUpdate = (source, details = {}) => {
  const affectedModules = new Set([
    source,
    ...(connections[source] || []),
  ])

  const event = {
    source,
    details,
    affectedModules: [...affectedModules],
    timestamp: new Date().toISOString(),
  }

  affectedModules.forEach((module) => {
    listeners.get(module)?.forEach((callback) => {
      try {
        callback(event)
      } catch (error) {
        console.error(
          `Financial synchronization error in ${module}:`,
          error
        )
      }
    })
  })

  listeners.get('all')?.forEach((callback) => {
    try {
      callback(event)
    } catch (error) {
      console.error('Financial synchronization error:', error)
    }
  })

  window.dispatchEvent(
    new CustomEvent('ledgerlift:financial-update', {
      detail: event,
    })
  )

  return event
}

// Compatibility with existing modules
export const publishFinancialChange = (modules = [], details = {}) => {
  const affectedModules = new Set()

  modules.forEach((module) => {
    affectedModules.add(module)

    ;(connections[module] || []).forEach((connectedModule) => {
      affectedModules.add(connectedModule)
    })
  })

  const event = {
    source: 'multiple',
    details,
    affectedModules: [...affectedModules],
    timestamp: new Date().toISOString(),
  }

  affectedModules.forEach((module) => {
    listeners.get(module)?.forEach((callback) => {
      try {
        callback(event)
      } catch (error) {
        console.error(
          `Financial synchronization error in ${module}:`,
          error
        )
      }
    })
  })

  listeners.get('all')?.forEach((callback) => {
    try {
      callback(event)
    } catch (error) {
      console.error('Financial synchronization error:', error)
    }
  })

  window.dispatchEvent(
    new CustomEvent('ledgerlift:financial-update', {
      detail: event,
    })
  )

  return event
}

export const subscribeFinancialChanges = (callback) =>
  subscribeAllFinancialUpdates((event) => {
    callback({
      modules: event.affectedModules,
      ...event,
    })
  })

export const subscribeAllFinancialUpdates = (callback) =>
  subscribeFinancialUpdates('all', callback)

export const getConnectedFinancialModules = (module) => [
  module,
  ...(connections[module] || []),
]
