/*
 * Drishti Elements
 *
 * Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>.
 * All rights reserved.
 *
 * PROPRIETARY.
 *
 * This file is the proprietary property of Ashutosh Sinha.
 * Copying, use, modification or distribution of this file, via any medium,
 * is not permitted except with the express prior written permission of the
 * copyright holder.
 *
 * See the LICENSE file in the root of this repository.
 */
/* drishti-python (preview): an optional Python-in-browser runner. A host declares reviewed Python functions (one plain .py file each, a
   signature, the packages it needs); a page calls one by name with typed arrays and gets a preview back. Pyodide runs in a worker served
   with the host's worker policy (the only response that may compile WebAssembly); the runtime is installed by command
   (tools/elements/python_runtime.py), never committed. Off unless the host turns it on and the page asks for this library: it is in no
   default bundle. Every figure it gives is a preview: the official figure is the server's. */
export { PYTHON_WORKER, PYTHON_STATES, PythonRunner } from './drishti_python-runner.js';
export { PYTHON_KINDS, PYTHON_PACKAGES, PythonError, functionTable, isKind, checkValue, byteSize } from './drishti_python-shapes.js';
