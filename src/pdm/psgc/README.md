# Philippine barangays (PSGC)

The provinces, cities, municipalities and barangays the PDM place picker offers.

- Source: the Philippine Standard Geographic Code of the Philippine Statistics Authority
  (https://psa.gov.ph/classification/psgc/), as packaged in `barangay_flat.json` of the
  `barangay` Python package (https://pypi.org/project/barangay/), data version 2026-10-12.
- Built by `scripts/build-psgc.mjs`; see that file to update after a new PSGC release.
- `areas.json` lists each province, Metro Manila and the cities outside a province;
  `areas/<code>.json` holds that area's cities and municipalities with their barangays.

The `barangay` package is used under its MIT licence:

```
MIT License

Copyright (c) 2025 Manuel B.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.```
