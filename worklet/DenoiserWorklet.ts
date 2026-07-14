import * as wasm_bindings from "./dist/df.js";
import MonoResampler from "./MonoResampler";

const SHIFT_16_BIT_NR = 32768;
const EXPECTED_SAMPLE_RATE = 48000;

class DenoiserWorklet extends AudioWorkletProcessor {
  // _rnContext
  private _dfn3Handle: number = 0;

  // _rnPtr
  private _rnPtr: number = 0;

  private _frameLength: number = 0;

  private _inputBuffer: number[] = [];
  private _outputBuffer: number[] = [];
  private _frameBuffer: Float32Array;
  private _destroyed: boolean = false;
  private _debugLogs: boolean = false;
  private _vadLogs: boolean = false;
  private _shouldDenoise: boolean = true;
  private _inputResampler: MonoResampler | undefined;
  private _outputResampler: MonoResampler | undefined;

  constructor(options: AudioWorkletNodeOptions) {
    super();

    this._debugLogs = options.processorOptions?.debugLogs ?? false;
    this._vadLogs = options.processorOptions?.vadLogs ?? false;

    if (this._debugLogs) {
      console.log(`Received a sample rate of ${sampleRate}`);
    }

    if (this._debugLogs) {
      console.log("DenoiserWorklet.constructor options:", options);
    }

    this._handleEvent();

    const dfn3WASMBuffer: ArrayBuffer = options.processorOptions?.dfn3WASMBuffer;
    if (!dfn3WASMBuffer) {
      throw "DenoiserWorklet must be initialized with an dfn3 WASM array buffer!";
    }

    const dfn3ModelDefinition: ArrayBuffer = options.processorOptions?.dfn3ModelDefinition;
    if (!dfn3ModelDefinition) {
      throw "DenoiserWorklet must be initialized with an dfn3 model definition array buffer!";
    }

    wasm_bindings.initSync(dfn3WASMBuffer);

    this._dfn3Handle = wasm_bindings.df_create(new Uint8Array(dfn3ModelDefinition), 50);
    this._frameLength = wasm_bindings.df_get_frame_length(this._dfn3Handle);

    this._inputResampler = new MonoResampler(sampleRate, EXPECTED_SAMPLE_RATE, this._frameLength * 2);
    this._outputResampler = new MonoResampler(EXPECTED_SAMPLE_RATE, sampleRate, this._frameLength * 2);

    this._frameBuffer = new Float32Array(this._frameLength);
  }

  removeNoise() {
    if (this._dfn3Handle) {
      const processed = wasm_bindings.df_process_frame(this._dfn3Handle, this._frameBuffer);

      return processed;
    } else {
      console.error("DenoiserWorklet tried to process noise without the dfn3 wasm module");
      return this._frameBuffer;
    }
  }

  process(inputs: Float32Array[][], outputs: Float32Array[][]) {
    // If the worklet has been destroyed, or the resamplers are undefiend (also implying destruction) then tell the browser we're ready for cleanup.
    if (this._destroyed || !this._inputResampler || !this._outputResampler) {
      return false;
    }

    // Awaiting initialization of wasm module
    if (!this._dfn3Handle) {
      return true;
    }

    const input = inputs[0];
    const output = outputs[0];

    if (!input[0]) {
      return true;
    }

    // Drain the first channel of the input into the buffer
    this._inputBuffer.push(...this._inputResampler.resample(input[0]));

    if (this._inputBuffer.length >= this._frameLength) {
      if (this._shouldDenoise) {
        // Pull the first 480 samples out of the input buffer and put it into the frame buffer
        for (let i = 0; i < this._frameLength; i++) {
          this._frameBuffer[i] = this._inputBuffer[i];
        }

        // Push the frame buffer into the output buffer
        this._outputBuffer.push(...this._outputResampler.resample(this.removeNoise()));
      } else {
        // copy orginal data
        this._outputBuffer.push(...this._inputBuffer.slice(0, this._frameLength));
      }
      // Slice the input buffer afterwards
      this._inputBuffer = this._inputBuffer.slice(this._frameLength);
    }

    if (this._outputBuffer.length >= output[0].length) {
      output.forEach((channel) => {
        for (let i = 0; i < channel.length; i++) {
          channel[i] = this._outputBuffer[i];
        }
      });
      this._outputBuffer = this._outputBuffer.slice(output[0].length);
    }

    return true;
  }

  _handleEvent() {
    this.port.onmessage = (event) => {
      if (event.data.message === "SET_ENABLED") {
        this._shouldDenoise = event.data.enable ?? this._shouldDenoise;

        if (this._debugLogs) {
          console.log("DenoiserWorklet.SET_ENABLED: ", this._shouldDenoise);
        }
      }
    };
  }
}
registerProcessor("DenoiserWorklet", DenoiserWorklet);
