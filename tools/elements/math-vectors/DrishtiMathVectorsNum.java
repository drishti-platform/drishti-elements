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

import com.ash.drishtiplatform.math.core.Mat;
import com.ash.drishtiplatform.math.core.MutableMat;
import com.ash.drishtiplatform.math.core.MutableVec;
import com.ash.drishtiplatform.math.core.Reduce;
import com.ash.drishtiplatform.math.core.Vec;
import com.ash.drishtiplatform.math.linalg.Blas;
import com.ash.drishtiplatform.math.linalg.Cholesky;
import com.ash.drishtiplatform.math.linalg.Decompose;
import com.ash.drishtiplatform.math.linalg.LeastSquares;
import com.ash.drishtiplatform.math.linalg.Lu;
import com.ash.drishtiplatform.math.linalg.Qr;
import com.ash.drishtiplatform.math.linalg.SymmetricEigen;
import com.ash.drishtiplatform.math.optim.MinResult;
import com.ash.drishtiplatform.math.optim.NelderMeadOptions;
import com.ash.drishtiplatform.math.optim.Objective;
import com.ash.drishtiplatform.math.optim.Optimise;
import com.ash.drishtiplatform.math.optim.RootResult;
import com.ash.drishtiplatform.math.optim.Scalar;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * Writes the shared test vectors of drishti-math's linear algebra and numerics (Elements) from the server's maths, drishti-math, so that both
 * answer the same inputs with figures that agree within the tolerances of the precision contract:
 * <ul>
 *   <li>{@code tests/elements/math-vectors/linalg.json}: dot, gemm, gemv, cholesky, lu, solve, qr, leastSquares, symmetricEigen (compared
 *       by solution and invariant: x, determinant, log-determinant, eigenvalues, residual norm; never factor by factor);</li>
 *   <li>{@code tests/elements/math-vectors/callbacks/numerics.json}: findRoot, minimiseScalar, nelderMead on named polynomial objectives,
 *       defined identically here and in tests/elements/math-vectors-callbacks.test.mjs;</li>
 *   <li>{@code tests/elements/math-vectors/callbacks/integrate.json}: simpson and integrate, which have no server twin, against closed-form
 *       integrals (the source says so).</li>
 * </ul>
 * The inputs come from a seeded generator and are written out, so the tests never re-create them. Run from the repository root:
 * <pre>java -cp math-core-0.3.0.jar tools/elements/math-vectors/DrishtiMathVectorsNum.java 0.3.0 &lt;drishti-math commit&gt;</pre>
 */
public final class DrishtiMathVectorsNum {
    private static long seed = 20261229L;

    private DrishtiMathVectorsNum() {
    }

    private static double next() {
        seed = seed * 6364136223846793005L + 1442695040888963407L;
        return ((seed >>> 11) * 0x1.0p-53) * 2 - 1;
    }

    private static double[] random(int count) {
        double[] v = new double[count];
        for (int i = 0; i < count; i++) {
            v[i] = next();
        }
        return v;
    }

    /** A symmetric positive definite matrix B B^T + n I of order n. */
    private static double[] spd(int n) {
        double[] b = random(n * n);
        double[] a = new double[n * n];
        for (int i = 0; i < n; i++) {
            for (int j = 0; j <= i; j++) {
                double s = 0;
                for (int k = 0; k < n; k++) {
                    s += b[i * n + k] * b[j * n + k];
                }
                a[i * n + j] = s + (i == j ? n : 0);
                a[j * n + i] = a[i * n + j];
            }
        }
        return a;
    }

    private static double[] symmetric(int n) {
        double[] b = random(n * n);
        double[] a = new double[n * n];
        for (int i = 0; i < n; i++) {
            for (int j = 0; j <= i; j++) {
                double v = (b[i * n + j] + b[j * n + i]) * 0.5;
                a[i * n + j] = v;
                a[j * n + i] = v;
            }
        }
        return a;
    }

    private static String num(double v) {
        if (Double.isNaN(v)) {
            return "\"NaN\"";
        }
        if (Double.isInfinite(v)) {
            return v > 0 ? "\"Infinity\"" : "\"-Infinity\"";
        }
        return Double.toString(v);
    }

    private static String arr(double[] v) {
        StringBuilder s = new StringBuilder("[");
        for (int i = 0; i < v.length; i++) {
            s.append(i == 0 ? "" : ",").append(num(v[i]));
        }
        return s.append(']').toString();
    }

    /** {"matrix": [[...], ...]} of a row-major array. */
    private static String matrix(double[] a, int rows, int cols) {
        StringBuilder s = new StringBuilder("{\"matrix\":[");
        for (int i = 0; i < rows; i++) {
            s.append(i == 0 ? "" : ",").append(arr(Arrays.copyOfRange(a, i * cols, (i + 1) * cols)));
        }
        return s.append("]}").toString();
    }

    private static String str(String v) {
        return "\"" + v + "\"";
    }

    private static String bound(String v) {
        return v.endsWith("Infinity") ? str(v) : v;
    }

    private static String objective(String name) {
        return "{\"objective\":\"" + name + "\"}";
    }

    private static String list(String... items) {
        return "[" + String.join(",", items) + "]";
    }

    private static String obj(String... kv) {
        StringBuilder s = new StringBuilder("{");
        for (int i = 0; i < kv.length; i += 2) {
            s.append(i == 0 ? "" : ",").append('"').append(kv[i]).append("\":").append(kv[i + 1]);
        }
        return s.append('}').toString();
    }

    private static Mat mat(double[] a, int r, int c) {
        return Mat.rowMajor(a, r, c);
    }

    private static Scalar scalar(String name) {
        return switch (name) {
            case "poly3" -> x -> x * x * x - 2 * x - 5;
            case "poly5" -> x -> x * x * x * x * x - x - 1;
            case "square2" -> x -> x * x - 2;
            case "triple1" -> x -> (x - 1) * (x - 1) * (x - 1);
            case "linear" -> x -> 3 * x - 1;
            case "identity" -> x -> x;
            case "bowl" -> x -> (x - 2) * (x - 2) + 1;
            case "quartic" -> x -> x * x * x * x - 3 * x * x * x + 2;
            case "vee" -> x -> Math.abs(x - 0.3);
            default -> throw new IllegalArgumentException(name);
        };
    }

    private static Objective objectiveFn(String name) {
        return switch (name) {
            case "rosenbrock" -> x -> 100 * (x[1] - x[0] * x[0]) * (x[1] - x[0] * x[0]) + (1 - x[0]) * (1 - x[0]);
            case "sphere3" -> x -> (x[0] - 1) * (x[0] - 1) + (x[1] - 2) * (x[1] - 2) + (x[2] - 3) * (x[2] - 3);
            case "beale" -> x -> {
                double a = 1.5 - x[0] + x[0] * x[1];
                double b = 2.25 - x[0] + x[0] * x[1] * x[1];
                double c = 2.625 - x[0] + x[0] * x[1] * x[1] * x[1];
                return a * a + b * b + c * c;
            };
            case "line1" -> x -> (x[0] + 4) * (x[0] + 4);
            default -> throw new IllegalArgumentException(name);
        };
    }

    private static String options(NelderMeadOptions o) {
        return obj("step", num(o.step()), "restartStep", num(o.restartStep()), "fTolerance", num(o.fTolerance()), "xTolerance", num(o.xTolerance()),
                "maxIterations", "" + o.maxIterations(), "maxRuns", "" + o.maxRuns());
    }

    private static String minResult(MinResult r) {
        return obj("x", arr(r.x()), "value", num(r.value()), "iterations", "" + r.iterations(), "evaluations", "" + r.evaluations(),
                "converged", "" + r.converged());
    }

    private static void write(Path out, String source, String tolerance, List<String> cases) throws Exception {
        Files.createDirectories(out.getParent());
        StringBuilder s = new StringBuilder("{\"source\":").append(str(source)).append(",\n \"tolerance\":").append(tolerance).append(",\n \"cases\":[\n");
        for (int i = 0; i < cases.size(); i++) {
            s.append("  ").append(cases.get(i)).append(i + 1 < cases.size() ? ",\n" : "\n");
        }
        s.append("]}\n");
        Files.writeString(out, s.toString(), StandardCharsets.UTF_8);
        System.out.println(cases.size() + " cases -> " + out);
    }

    public static void main(String[] args) throws Exception {
        String version = args.length > 0 ? args[0] : "0.3.0";
        String commit = args.length > 1 ? args[1] : "unknown";
        String twin = "drishti-math " + version + " (" + commit + "), by tools/elements/math-vectors/DrishtiMathVectorsNum.java";
        List<String> la = new ArrayList<>();
        for (int n : new int[] {0, 1, 5, 128, 129, 300}) {
            double[] x = random(n);
            double[] y = random(n);
            la.add(obj("name", str("dot n=" + n), "fn", str("dot"), "args", list(arr(x), arr(y)), "expect", num(Reduce.dot(Vec.of(x), Vec.of(y)))));
        }
        int[][] shapes = {{1, 1, 1}, {2, 3, 4}, {5, 5, 5}, {3, 200, 2}, {12, 7, 9}};
        for (int[] s : shapes) {
            double[] a = random(s[0] * s[1]);
            double[] b = random(s[1] * s[2]);
            double[] c0 = random(s[0] * s[2]);
            MutableMat c = MutableMat.rowMajor(c0.clone(), s[0], s[2]);
            double alpha = 1.5;
            double beta = s[0] == 5 ? 0.0 : -0.5;
            Blas.gemm(alpha, mat(a, s[0], s[1]), mat(b, s[1], s[2]), beta, c);
            la.add(obj("name", str("gemm " + s[0] + "x" + s[1] + "x" + s[2]), "fn", str("gemm"),
                    "args", list(num(alpha), matrix(a, s[0], s[1]), matrix(b, s[1], s[2]), num(beta), matrix(c0, s[0], s[2])),
                    "expect", matrix(c.asMat().toRowMajorArray(), s[0], s[2])));
            double[] x = random(s[1]);
            double[] y0 = random(s[0]);
            MutableVec y = MutableVec.of(y0.clone());
            Blas.gemv(alpha, mat(a, s[0], s[1]), Vec.of(x), beta, y);
            la.add(obj("name", str("gemv " + s[0] + "x" + s[1]), "fn", str("gemv"),
                    "args", list(num(alpha), matrix(a, s[0], s[1]), arr(x), num(beta), arr(y0)), "expect", arr(y.asVec().toArray())));
        }
        for (int n : new int[] {1, 2, 3, 5, 8, 20}) {
            double[] a = spd(n);
            double[] b = random(n);
            Cholesky ch = Decompose.cholesky(mat(a, n, n));
            la.add(obj("name", str("cholesky spd " + n), "fn", str("cholesky"), "args", list(matrix(a, n, n)),
                    "expect", obj("order", "" + n, "logDeterminant", num(ch.logDeterminant()))));
            la.add(obj("name", str("cholesky solve spd " + n), "fn", str("cholesky"), "args", list(matrix(a, n, n)),
                    "then", obj("method", str("solve"), "args", list(arr(b))), "expect", arr(ch.solve(Vec.of(b)))));
        }
        double[] notPd = {1, 2, 2, 1};
        la.add(obj("name", str("cholesky refuses a matrix that is not positive definite"), "fn", str("cholesky"), "args", list(matrix(notPd, 2, 2)), "throws", "true"));
        la.add(obj("name", str("cholesky refuses a matrix that is not square"), "fn", str("cholesky"), "args", list(matrix(new double[] {1, 2, 3, 4, 5, 6}, 2, 3)), "throws", "true"));
        la.add(obj("name", str("cholesky refuses NaN"), "fn", str("cholesky"), "args", list(matrix(new double[] {1, Double.NaN, Double.NaN, 1}, 2, 2)), "throws", "true"));
        for (int n : new int[] {1, 2, 3, 5, 8, 20}) {
            double[] a = random(n * n);
            double[] b = random(n);
            Lu lu = Decompose.lu(mat(a, n, n));
            la.add(obj("name", str("lu random " + n), "fn", str("lu"), "args", list(matrix(a, n, n)),
                    "expect", obj("order", "" + n, "singular", "" + lu.isSingular(), "determinant", num(lu.determinant()))));
            la.add(obj("name", str("lu solve random " + n), "fn", str("lu"), "args", list(matrix(a, n, n)),
                    "then", obj("method", str("solve"), "args", list(arr(b))), "expect", arr(lu.solve(Vec.of(b)))));
            la.add(obj("name", str("solve random " + n), "fn", str("solve"), "args", list(matrix(a, n, n), arr(b)),
                    "expect", arr(Decompose.solve(mat(a, n, n), Vec.of(b)))));
        }
        double[] sing = {1, 2, 3, 2, 4, 6, 1, 0, 1};
        Lu ls = Decompose.lu(mat(sing, 3, 3));
        la.add(obj("name", str("lu flags an exactly singular matrix"), "fn", str("lu"), "args", list(matrix(sing, 3, 3)),
                "expect", obj("singular", "" + ls.isSingular(), "determinant", num(ls.determinant()))));
        la.add(obj("name", str("lu solve refuses an exactly singular matrix"), "fn", str("lu"), "args", list(matrix(sing, 3, 3)),
                "then", obj("method", str("solve"), "args", list(arr(new double[] {1, 2, 3}))), "throws", "true"));
        la.add(obj("name", str("solve refuses an exactly singular matrix"), "fn", str("solve"), "args", list(matrix(sing, 3, 3), arr(new double[] {1, 2, 3})), "throws", "true"));
        la.add(obj("name", str("solve refuses a b of the wrong length"), "fn", str("solve"), "args", list(matrix(new double[] {2, 0, 0, 2}, 2, 2), arr(new double[] {1, 2, 3})), "throws", "true"));
        for (int[] s : new int[][] {{1, 1}, {3, 2}, {6, 3}, {5, 5}, {40, 4}, {130, 2}}) {
            double[] a = random(s[0] * s[1]);
            double[] b = random(s[0]);
            Qr q = Decompose.qr(mat(a, s[0], s[1]));
            LeastSquares lsq = q.leastSquares(Vec.of(b));
            la.add(obj("name", str("qr leastSquares " + s[0] + "x" + s[1]), "fn", str("qr"), "args", list(matrix(a, s[0], s[1])),
                    "then", obj("method", str("leastSquares"), "args", list(arr(b))), "expect", obj("x", arr(lsq.x()), "residualNorm", num(lsq.residualNorm()))));
            la.add(obj("name", str("leastSquares " + s[0] + "x" + s[1]), "fn", str("leastSquares"), "args", list(matrix(a, s[0], s[1]), arr(b)),
                    "expect", obj("x", arr(lsq.x()), "residualNorm", num(lsq.residualNorm()))));
        }
        double[] deficient = {1, 2, 2, 4, 3, 6};
        la.add(obj("name", str("leastSquares refuses a rank-deficient matrix"), "fn", str("leastSquares"), "args", list(matrix(deficient, 3, 2), arr(new double[] {1, 2, 3})), "throws", "true"));
        la.add(obj("name", str("leastSquares refuses fewer rows than columns"), "fn", str("leastSquares"), "args", list(matrix(new double[] {1, 2, 3}, 1, 3), arr(new double[] {1})), "throws", "true"));
        for (int n : new int[] {1, 2, 3, 4, 6, 10, 16}) {
            double[] a = n == 4 ? spd(n) : symmetric(n);
            SymmetricEigen e = Decompose.symmetricEigen(mat(a, n, n));
            la.add(obj("name", str("symmetricEigen " + n), "fn", str("symmetricEigen"), "args", list(matrix(a, n, n)),
                    "expect", obj("order", "" + n, "values", arr(e.values()))));
        }
        double[] diag = {3, 0, 0, 0, 1, 0, 0, 0, 2};
        SymmetricEigen ed = Decompose.symmetricEigen(mat(diag, 3, 3));
        la.add(obj("name", str("symmetricEigen of a diagonal matrix"), "fn", str("symmetricEigen"), "args", list(matrix(diag, 3, 3)),
                "expect", obj("values", arr(ed.values()), "vectors", matrix(ed.vectors().toRowMajorArray(), 3, 3), "sweeps", "" + ed.sweeps())));
        la.add(obj("name", str("symmetricEigen refuses an infinity"), "fn", str("symmetricEigen"), "args", list(matrix(new double[] {1, 0, Double.POSITIVE_INFINITY, 1}, 2, 2)), "throws", "true"));
        write(Path.of("tests/elements/math-vectors/linalg.json"), twin, "{\"rel\":1e-10,\"abs\":1e-13}", la);

        List<String> nu = new ArrayList<>();
        Object[][] roots = {{"poly3", 2.0, 3.0, 1e-12}, {"poly5", 1.0, 2.0, 1e-14}, {"square2", 0.0, 2.0, 1e-10}, {"triple1", 0.0, 3.0, 1e-12},
            {"linear", -1.0, 1.0, 1e-15}, {"identity", 0.0, 1.0, 1e-12}, {"poly3", 2.0, 3.0, 1e-3}};
        for (Object[] r : roots) {
            RootResult rr = Optimise.findRoot(scalar((String) r[0]), (double) r[1], (double) r[2], (double) r[3]);
            nu.add(obj("name", str("findRoot " + r[0] + " tolerance " + r[3]), "fn", str("findRoot"),
                    "args", list(objective((String) r[0]), num((double) r[1]), num((double) r[2]), num((double) r[3])),
                    "expect", obj("root", num(rr.root()), "value", num(rr.value()), "iterations", "" + rr.iterations(), "converged", "" + rr.converged())));
        }
        nu.add(obj("name", str("findRoot refuses a bracket without a sign change"), "fn", str("findRoot"), "args", list(objective("bowl"), "0.0", "5.0", "1e-10"), "throws", "true"));
        nu.add(obj("name", str("findRoot refuses a missing tolerance"), "fn", str("findRoot"), "args", list(objective("poly3"), "2.0", "3.0"), "throws", "true"));
        Object[][] mins = {{"bowl", 0.0, 5.0, 1e-10}, {"quartic", 0.0, 4.0, 1e-10}, {"vee", -1.0, 1.0, 1e-9}, {"poly3", 0.0, 3.0, 1e-8}};
        for (Object[] r : mins) {
            MinResult mr = Optimise.minimiseScalar(scalar((String) r[0]), (double) r[1], (double) r[2], (double) r[3]);
            nu.add(obj("name", str("minimiseScalar " + r[0] + " tolerance " + r[3]), "fn", str("minimiseScalar"),
                    "args", list(objective((String) r[0]), num((double) r[1]), num((double) r[2]), num((double) r[3])), "expect", minResult(mr)));
        }
        nu.add(obj("name", str("minimiseScalar refuses a > b"), "fn", str("minimiseScalar"), "args", list(objective("bowl"), "5.0", "0.0", "1e-10"), "throws", "true"));
        Object[][] nms = {{"rosenbrock", new double[] {-1.2, 1}}, {"sphere3", new double[] {0, 0, 0}}, {"beale", new double[] {1, 1}}, {"line1", new double[] {10}}};
        for (Object[] r : nms) {
            MinResult mr = Optimise.nelderMead(objectiveFn((String) r[0]), (double[]) r[1], NelderMeadOptions.defaults());
            nu.add(obj("name", str("nelderMead " + r[0] + " defaults"), "fn", str("nelderMead"),
                    "args", list(objective((String) r[0]), arr((double[]) r[1]), options(NelderMeadOptions.defaults())), "expect", minResult(mr)));
        }
        NelderMeadOptions few = new NelderMeadOptions(0.5, 0.1, 1e-10, 1e-6, 40, 2);
        nu.add(obj("name", str("nelderMead rosenbrock capped at 40 iterations"), "fn", str("nelderMead"),
                "args", list(objective("rosenbrock"), arr(new double[] {-1.2, 1}), options(few)),
                "expect", minResult(Optimise.nelderMead(objectiveFn("rosenbrock"), new double[] {-1.2, 1}, few))));
        nu.add(obj("name", str("nelderMead refuses an empty start"), "fn", str("nelderMead"), "args", list(objective("line1"), "[]", options(few)), "throws", "true"));
        nu.add(obj("name", str("nelderMead refuses missing options"), "fn", str("nelderMead"), "args", list(objective("line1"), "[1.0]"), "throws", "true"));
        // the exponent values of minimiseScalar / nelderMead are compared to 1e-12 relative; the counts and flags exactly
        write(Path.of("tests/elements/math-vectors/callbacks/numerics.json"), twin, "{\"rel\":1e-12,\"abs\":1e-15}", nu);

        List<String> in = new ArrayList<>();
        String opts = "{\"tolerance\":1e-12,\"relTolerance\":1e-12,\"maxIntervals\":200}";
        Object[][] ints = {{"gauss", "-Infinity", "Infinity", Math.sqrt(Math.PI)}, {"cubic", "0.0", "2.0", 4.0}, {"invsqrt", "0.0", "1.0", 2.0},
            {"sine", "0.0", num(Math.PI), 2.0}, {"exp", "0.0", "1.0", Math.E - 1}, {"decay", "0.0", "Infinity", 1.0},
            {"lorentz", "-Infinity", "Infinity", Math.PI}, {"exp", "-Infinity", "0.0", 1.0}, {"cubic", "2.0", "0.0", -4.0}, {"cubic", "1.0", "1.0", 0.0}};
        for (Object[] r : ints) {
            boolean singular = r[0].equals("invsqrt");
            String name = "integrate " + r[0] + " over [" + r[1] + ", " + r[2] + "]" + (singular ? " (end-point singularity: tol 1e-9, the estimate's own accuracy)" : "");
            String[] kv = {"name", str(name), "fn", str("integrate"), "args", list(objective((String) r[0]), bound((String) r[1]), bound((String) r[2]), opts),
                "expect", obj("value", num((double) r[3]), "converged", "true")};
            in.add(singular ? obj(kv[0], kv[1], kv[2], kv[3], kv[4], kv[5], kv[6], kv[7], "tol", "{\"rel\":1e-9,\"abs\":0}") : obj(kv));
        }
        in.add(obj("name", str("simpson is exact for a cubic"), "fn", str("simpson"), "args", list(objective("cubic"), "0.0", "2.0", "2"), "expect", num(4.0)));
        in.add(obj("name", str("simpson sine on 100 intervals (rule error 1.1e-8: tol 2e-8)"), "fn", str("simpson"), "args", list(objective("sine"), "0.0", num(Math.PI), "100"),
                "expect", num(2.0), "tol", "{\"rel\":1e-8,\"abs\":0}"));
        in.add(obj("name", str("simpson exp on 1000 intervals (rule error 1.4e-14 relative)"), "fn", str("simpson"), "args", list(objective("exp"), "0.0", "1.0", "1000"),
                "expect", num(Math.E - 1)));
        in.add(obj("name", str("simpson refuses an odd interval count"), "fn", str("simpson"), "args", list(objective("cubic"), "0.0", "2.0", "3"), "throws", "true"));
        in.add(obj("name", str("simpson refuses an infinite bound"), "fn", str("simpson"), "args", list(objective("decay"), "0.0", "\"Infinity\"", "100"), "throws", "true"));
        in.add(obj("name", str("integrate refuses missing options"), "fn", str("integrate"), "args", list(objective("cubic"), "0.0", "2.0"), "throws", "true"));
        write(Path.of("tests/elements/math-vectors/callbacks/integrate.json"),
                "closed-form integrals (no server twin: the server's maths has no quadrature): sqrt(pi), 4, 2, 2, e - 1, 1, pi, 1, -4, 0; by tools/elements/math-vectors/DrishtiMathVectorsNum.java",
                "{\"rel\":1e-12,\"abs\":1e-15}", in);
    }
}
