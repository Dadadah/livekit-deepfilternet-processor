# Livekit DFN3 Processor

#### A Livekit processor using DFN3 to suppress noise in input microphone streams.

This processor will resample incoming audio to 48000hz, process the audio with DFN3, then resample the audio back to the input sample rate. If the incoming audio is already 48000hz, no resampling will occur. If the audio must be resampled, DFN3 will not perform as well, but most noise will still be suppressed. This processor only operates on a single channel, so any microphone data processed will be output as mono.

## Building WASM Module and Worklet

To build the WASM DFN3 module and Worklet, run

```
pnpm i

pnpm build:worklet
```

This will build the worklet and wasm file into the dist directory which should then be hosted by a CDN.

## Usage

```
import { DenoiseTrackProcessor } from "livekit-deepfilternet-processor";

track.setProcessor(new DenoiseTrackProcessor());
```

By default, this library uses the worklet hosted by this repo using jsdeliver. For security reasons, you can update the CDN location of the worklet the processor uses by passing an options struct with `workletCDNURL` referencing a url. The URL must end in a slash, and the cdn must contain both DenoiserWorklet.js and dfn3.wasm.

```
import { DenoiseTrackProcessor } from "livekit-deepfilternet-processor";

track.setProcessor(new DenoiseTrackProcessor({ workletCDNURL: "https://example.com/file/serve/location/" }));
```
