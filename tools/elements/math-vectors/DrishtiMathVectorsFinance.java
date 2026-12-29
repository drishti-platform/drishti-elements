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
import com.ash.drishtiplatform.math.core.Vec;
import com.ash.drishtiplatform.quant.var.ParametricForms;
import com.ash.drishtiplatform.quant.var.VarMath;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * Writes the shared test vectors of drishti-math-finance (Elements) from the server's risk maths, risk-quant (VarMath, ParametricForms), into
 * {@code tests/elements/math-vectors/finance.json}. P&amp;L vectors come from a seeded generator, with exact ties, near ties (within 1e-12 of the
 * largest absolute value) and signed zeros, and are written out. Run from the repository root:
 * <pre>java -cp math-core-0.3.0.jar:risk-quant-0.6.0.jar tools/elements/math-vectors/DrishtiMathVectorsFinance.java 0.6.0 &lt;drishti-risk commit&gt;</pre>
 */
public final class DrishtiMathVectorsFinance {
    private static long seed = 20261230L;

    private DrishtiMathVectorsFinance() {
    }

    private static double next() {
        seed = seed * 6364136223846793005L + 1442695040888963407L;
        return ((seed >>> 11) * 0x1.0p-53) * 2 - 1;
    }

    /** A P&amp;L vector of n values, in money units, rounded to cents so that some values tie. */
    private static double[] pnl(int n, double scale) {
        double[] v = new double[n];
        for (int i = 0; i < n; i++) {
            v[i] = Math.round(next() * scale * 100) / 100.0;
        }
        return v;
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

    private static String matrix(double[] a, int n) {
        StringBuilder s = new StringBuilder("{\"matrix\":[");
        for (int i = 0; i < n; i++) {
            s.append(i == 0 ? "" : ",").append(arr(Arrays.copyOfRange(a, i * n, (i + 1) * n)));
        }
        return s.append("]}").toString();
    }

    private static String str(String v) {
        return "\"" + v + "\"";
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

    /** A covariance matrix B B^T / n of order n (positive semi-definite, exactly symmetric). */
    private static double[] cov(int n) {
        double[] b = new double[n * n];
        for (int i = 0; i < b.length; i++) {
            b[i] = next();
        }
        double[] a = new double[n * n];
        for (int i = 0; i < n; i++) {
            for (int j = 0; j <= i; j++) {
                double s = 0;
                for (int k = 0; k < n; k++) {
                    s += b[i * n + k] * b[j * n + k];
                }
                a[i * n + j] = s / n;
                a[j * n + i] = s / n;
            }
        }
        return a;
    }

    public static void main(String[] args) throws Exception {
        String version = args.length > 0 ? args[0] : "0.6.0";
        String commit = args.length > 1 ? args[1] : "unknown";
        List<String> c = new ArrayList<>();
        for (int n : new int[] {0, 1, 7, 100, 250, 509, 1000}) {
            for (double alpha : new double[] {0.95, 0.975, 0.99}) {
                c.add(obj("name", str("tailRank n=" + n + " alpha=" + alpha), "fn", str("tailRank"), "args", list("" + n, num(alpha)),
                        "expect", "" + VarMath.rank(n, alpha)));
            }
        }
        List<double[]> vectors = new ArrayList<>();
        vectors.add(new double[0]);
        vectors.add(new double[] {-3.5});
        vectors.add(new double[] {-5, 3, -2, 7, -9, 1, 0, -1});
        vectors.add(new double[] {-2, -2, -2, 1, 1, -2, 5, -2, 0.0, -0.0});
        double[] near = pnl(250, 1e6);
        near[17] = near[3] + 1e-7;                       // a near tie with value 3 (1e-13 of the largest)
        near[40] = near[3];
        vectors.add(near);
        vectors.add(pnl(100, 1000));
        vectors.add(pnl(509, 2.5e5));
        int k = 0;
        for (double[] v : vectors) {
            for (double alpha : new double[] {0.95, 0.975, 0.99}) {
                for (VarMath.RankRule rule : new VarMath.RankRule[] {VarMath.RankRule.KTH_WORST, VarMath.RankRule.INTERPOLATED}) {
                    c.add(obj("name", str("historicalVar vector " + k + " (n=" + v.length + ") alpha=" + alpha + " " + rule), "fn", str("historicalVar"),
                            "args", list(arr(v), num(alpha), str(rule.name())), "expect", num(VarMath.var(v, alpha, rule))));
                }
                if (v.length == 0) {                         // the server's es fails on an empty vector (no worst value): refused here too
                    c.add(obj("name", str("expectedShortfall refuses an empty vector alpha=" + alpha), "fn", str("expectedShortfall"),
                            "args", list(arr(v), num(alpha)), "throws", "true"));
                    continue;
                }
                c.add(obj("name", str("expectedShortfall vector " + k + " (n=" + v.length + ") alpha=" + alpha), "fn", str("expectedShortfall"),
                        "args", list(arr(v), num(alpha)), "expect", num(VarMath.es(v, alpha))));
            }
            k++;
        }
        c.add(obj("name", str("historicalVar refuses NaN"), "fn", str("historicalVar"), "args", list(arr(new double[] {1, Double.NaN}), "0.99", str("KTH_WORST")), "throws", "true"));
        c.add(obj("name", str("historicalVar refuses a missing rule"), "fn", str("historicalVar"), "args", list(arr(new double[] {1, 2}), "0.99"), "throws", "true"));
        c.add(obj("name", str("historicalVar refuses a rule spelled otherwise"), "fn", str("historicalVar"), "args", list(arr(new double[] {1, 2}), "0.99", str("kth-worst")), "throws", "true"));
        c.add(obj("name", str("expectedShortfall refuses a confidence of 1"), "fn", str("expectedShortfall"), "args", list(arr(new double[] {1, 2}), "1.0"), "throws", "true"));
        for (int n : new int[] {1, 2, 5, 12}) {
            double[] a = cov(n);
            double[] w = new double[n];
            for (int i = 0; i < n; i++) {
                w[i] = Math.round(next() * 1e6) / 1.0;
            }
            for (double conf : new double[] {0.95, 0.99}) {
                c.add(obj("name", str("normalPortfolioVar n=" + n + " c=" + conf), "fn", str("normalPortfolioVar"), "args", list(arr(w), matrix(a, n), num(conf)),
                        "expect", num(ParametricForms.normalPortfolioVar(Vec.of(w), Mat.rowMajor(a, n, n), conf))));
                c.add(obj("name", str("componentNormalVar n=" + n + " c=" + conf), "fn", str("componentNormalVar"), "args", list(arr(w), matrix(a, n), num(conf)),
                        "expect", arr(ParametricForms.componentNormalVar(Vec.of(w), Mat.rowMajor(a, n, n), conf))));
            }
        }
        c.add(obj("name", str("normalPortfolioVar refuses a matrix that is not symmetric"), "fn", str("normalPortfolioVar"),
                "args", list(arr(new double[] {1, 1}), matrix(new double[] {1, 0.5, 0.4, 1}, 2), "0.99"), "throws", "true"));
        c.add(obj("name", str("componentNormalVar refuses a matrix that is not positive semi-definite"), "fn", str("componentNormalVar"),
                "args", list(arr(new double[] {1, -1}), matrix(new double[] {1, 2, 2, 1}, 2), "0.99"), "throws", "true"));
        double[][] tcases = {{0, 1, 5, 0.99}, {1000, 25000, 3.5, 0.975}, {-200, 1e6, 30, 0.95}, {0, 1, 2.5, 0.999}};
        for (double[] t : tcases) {
            c.add(obj("name", str("studentTVar mean=" + t[0] + " sigma=" + t[1] + " nu=" + t[2] + " c=" + t[3] + " (t quantile: tol 1e-11)"), "fn", str("studentTVar"),
                    "args", list(num(t[0]), num(t[1]), num(t[2]), num(t[3])), "expect", num(ParametricForms.studentTVar(t[0], t[1], t[2], t[3])),
                    "tol", "{\"rel\":1e-11,\"abs\":0}"));
            c.add(obj("name", str("studentTExpectedShortfall mean=" + t[0] + " sigma=" + t[1] + " nu=" + t[2] + " c=" + t[3] + " (t quantile: tol 1e-11)"),
                    "fn", str("studentTExpectedShortfall"), "args", list(num(t[0]), num(t[1]), num(t[2]), num(t[3])),
                    "expect", num(ParametricForms.studentTExpectedShortfall(t[0], t[1], t[2], t[3])), "tol", "{\"rel\":1e-11,\"abs\":0}"));
        }
        c.add(obj("name", str("studentTVar refuses nu <= 2"), "fn", str("studentTVar"), "args", list("0", "1", "2", "0.99"), "throws", "true"));
        double[][] cf = {{0, 1, 0, 0, 0.99}, {0, 1, -0.5, 3, 0.99}, {500, 2e4, 0.3, 1.2, 0.975}, {0, 1, -1, 0.5, 0.95}};
        for (double[] t : cf) {
            c.add(obj("name", str("cornishFisherVar mean=" + t[0] + " sigma=" + t[1] + " S=" + t[2] + " K=" + t[3] + " c=" + t[4]), "fn", str("cornishFisherVar"),
                    "args", list(num(t[0]), num(t[1]), num(t[2]), num(t[3]), num(t[4])), "expect", num(ParametricForms.cornishFisherVar(t[0], t[1], t[2], t[3], t[4]))));
        }
        c.add(obj("name", str("cornishFisherVar refuses an expansion that is not increasing"), "fn", str("cornishFisherVar"), "args", list("0", "1", "-3", "0", "0.99"), "throws", "true"));
        c.add(obj("name", str("cornishFisherVar refuses a confidence outside (0, 1)"), "fn", str("cornishFisherVar"), "args", list("0", "1", "0", "0", "1.5"), "throws", "true"));
        for (double days : new double[] {0, 1, 73, 182, 365, 366, 3650, -30, 0.5}) {
            c.add(obj("name", str("yearFraction " + days + " days (days / 365.0, as the server's tenor and exposure dates)"), "fn", str("yearFraction"),
                    "args", list(num(days)), "expect", num(days / 365.0)));
        }
        c.add(obj("name", str("yearFraction of NaN is NaN"), "fn", str("yearFraction"), "args", list(num(Double.NaN)), "expect", num(Double.NaN)));
        Path out = Path.of("tests/elements/math-vectors/finance.json");
        StringBuilder s = new StringBuilder("{\"source\":").append(str("risk-quant " + version + " (drishti-risk " + commit
                + "): VarMath.rank, var, es and ParametricForms; yearFraction is days / 365.0 as the server's dates; by tools/elements/math-vectors/DrishtiMathVectorsFinance.java"))
                .append(",\n \"tolerance\":{\"rel\":1e-12,\"abs\":1e-12},\n \"cases\":[\n");
        for (int i = 0; i < c.size(); i++) {
            s.append("  ").append(c.get(i)).append(i + 1 < c.size() ? ",\n" : "\n");
        }
        s.append("]}\n");
        Files.writeString(out, s.toString(), StandardCharsets.UTF_8);
        System.out.println(c.size() + " cases -> " + out);
    }
}
