# wif

`wif` is a small CLI that refreshes your current public outbound IP location, useful when checking a VPN node.

## Run

```sh
npm start
```

Or directly:

```sh
node ./bin/wif.js
```

## Options

```sh
node ./bin/wif.js --interval 5s
node ./bin/wif.js --interval 1m
node ./bin/wif.js --once
```

The default refresh interval is 1 minute.

## Provider failures

`wif` tries multiple public IP location providers, including `ipinfo.io`, `ipapi.co`, `ip-api.com`, `ifconfig.co`, and `ipwho.is`. If `ipinfo.io` returns `429`, the anonymous quota for the current outbound IP has been rate limited. Set `IPINFO_TOKEN` to use your own ipinfo.io token:

```sh
IPINFO_TOKEN=your_token node ./bin/wif.js --once
```

If `ifconfig.co` or `ipwho.is` fail during TLS connection, the current network path to those providers is failing. `wif` also tries `ipapi.co`, which is useful as a fallback on networks where those hosts reject or drop TLS connections.

The `place`, `city`, and `region` fields use a slow animated wave highlight. The palette is stable for the current city/region/country, so a different VPN location should usually get a different color mood.

The bottom line shows the countdown until the next refresh:

```txt
Update in 7 seconds · Press Ctrl+C to stop.
```

If the detected location includes China, Hong Kong, Taiwan, or Macau variants, the highlighted location switches to a fast red alert style instead of the wave palette.
