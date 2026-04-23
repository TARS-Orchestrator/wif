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

The `place`, `city`, and `region` fields use a slow animated wave highlight. The palette is stable for the current city/region/country, so a different VPN location should usually get a different color mood.

The bottom line shows the countdown until the next refresh:

```txt
Update in 7 seconds · Press Ctrl+C to stop.
```

If the detected location includes China, Hong Kong, Taiwan, or Macau variants, the highlighted location switches to a fast red alert style instead of the wave palette.
