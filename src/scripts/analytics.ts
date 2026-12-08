if (location.hostname === 'awln.dev') {
  import('posthog-js').then(({ default: posthog }) => {
    posthog.init('phc_YrGXbAy5VOj2nn5PNaPp1uC9s8I7JMVkefOizAsQht6', {
      api_host: 'https://us.i.posthog.com',
      capture_pageview: 'history_change',
    });
  });
}
