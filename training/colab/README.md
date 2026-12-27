# CPU acoustic validation

Upload [the notebook](euphonia_pitch_formant_validation.ipynb) to Colab, choose a standard CPU runtime, edit the first cell if needed and Run all. Allow Drive mounting. Each UTC run creates MyDrive/Euphonia/<RUN>/results.json and results.md. Use a fresh RUN for retries. The notebook downloads only the pinned [Euphonia module](https://github.com/Yuuzulight/Euphonia/blob/6cd66f63b45760a2f0474fe3fde1514a06fad0e5/dashboard-react/public/wasm/analysis_core.py) by default and checks its SHA256. The [repository license](../../LICENSE) restricts commercial use.

Use Colab's NumPy, SciPy and threadpoolctl. Processing is serial with native numerical pools limited to one thread. No training, accelerator or paid service is required. Default work is 497 frames. For offline verification from the checkout install numpy scipy threadpoolctl nbformat pytest and run `python -m pytest scripts training/colab -q`. The test imports the local tracker, uses temporary output and exercises speech grouping on tones. Colab, Drive and live speech streaming have not been exercised.

## Reading the results

* Each condition contains three synthetic vowels at 80 through 400 Hz in 20 Hz steps, ten silent frames and ten differenced-noise frames. A harmonic source drives three resonators. Targets are pole frequencies, not perceptual annotations. Each 40 ms mono frame at 16 kHz receives independent RMS-scaled white or pink (1/f power) noise. Silence uses 0.1 reference RMS since its SNR is undefined.
* Pitch MAE, RMSE and gross fraction (absolute relative error strictly above 20%) use only jointly voiced frames. Check TP, FP, FN and voicing F1 before interpreting small errors. No matches gives null or NA. LPC compares ascending poles by rank on every reference vowel regardless of pitch detection. Missing ranks reduce the per-rank n in JSON. Rank swaps count as errors. This tests raw order-10 LPC and YIN, excluding application resampling and smoothing.
* Latency is wall time per paired tracker call including pole selection, excluding I/O and synthesis. Percentiles depend on hardware and runtime load.

## Optional public speech

Set STREAM to True to install datasets 4.x and SoundFile and stream [LibriSpeech](https://huggingface.co/datasets/openslr/librispeech_asr/tree/71cacbfb7e2354c4226d01e70d77d5fca3d04ba1) using [streaming](https://huggingface.co/docs/datasets/v4.4.1/en/stream) and [Audio with decoding disabled](https://github.com/huggingface/datasets/blob/4.4.1/src/datasets/features/audio.py). SoundFile reads embedded FLAC bytes. Attribution applies to derived speech statistics in both reports. V. Panayotov, G. Chen, D. Povey and S. Khudanpur, [LibriSpeech, 2015](https://www.openslr.org/12/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Retain attribution and identify changes when sharing.

Choose clean or other and validation or test. Defaults scan at most 600 rows for up to five speakers, three clips each and five seconds per clip (up to 75 seconds analyzed). Network reads can include larger Parquet blocks. Source order can yield fewer speakers and a biased sample. Check actual group counts. No audio is exported. Synthetic results are saved before streaming.

Speech has no tracker ground truth. Inspect voiced fraction, voiced pitch percentiles, three-pole availability and adjacent voiced jumps exceeding half an octave at 10 ms hops. First ten jump locations are clip ID and seconds from clip start. These flags may reflect genuine prosody. LibriSpeech supplies no accent field. Supply documented ACCENTS entries keyed by string speaker ID for pooled frame summaries. Unmapped speakers contribute only to speaker summaries.
