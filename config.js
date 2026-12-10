// Browser-safe settings only. OAuth secrets and access tokens must stay on the server.
window.TRADEVANTA_CONFIG = {
  mode: 'deriv-demo', // 'simulation' | 'deriv-demo'; real-money execution is deliberately disabled
  apiBase: '',
  publicWs: 'wss://api.derivws.com/trading/v1/options/ws/public',
  demoLimits: { maxStake: 5, maxTrades: 20 },
  // Public links. Leave a social link empty ('') to hide it everywhere on the site.
  links: {
    derivSignup: 'https://t.deriv.link/?t=GRQQ5Y5WH62C',
    tradingView: 'https://www.tradingview.com/?aff_id=170153',
    contactEmail: '',
    telegram: '', whatsapp: '', x: '', instagram: '', youtube: '', tiktok: ''
  },
  execution: { realMoneyEnabled: false, strategyAutomationEnabled: false, requireExplicitConfirmation: true }
};
