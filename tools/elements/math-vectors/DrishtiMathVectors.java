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
/*
 * The shared test vectors of drishti-math (the browser library), written from the server's maths: every expected value of a function with a
 * server twin is computed here by that twin (Drishti Math, and the Drishti Risk quant library for the tail measures), never typed by hand.
 * The twin's own reference tables (special functions and distributions, computed at 40 digits) are converted as they are. Functions with no
 * twin get their expected values from exact BigDecimal arithmetic here, and their file says so.
 *
 *   java -cp <math-core.jar> tools/elements/math-vectors/DrishtiMathVectors.java <out dir> <tables dir> "<twin version and commit>"
 *
 * <tables dir> is Drishti Math's java/math-core/src/test/resources/tables. Then run manifest.py beside this file (the SHA-256 guard).
 * additions.json holds the functions the server is gaining (M-1): written in the shared format, the server's tests read it as their
 * acceptance vectors; once the server has them, its twin computes that file here like the others.
 */
import com.ash.drishtiplatform.math.core.*;
import com.ash.drishtiplatform.math.interp.*;
import com.ash.drishtiplatform.math.special.Special;
import com.ash.drishtiplatform.math.stats.descriptive.*;
import com.ash.drishtiplatform.math.stats.distribution.*;
import com.ash.drishtiplatform.math.stats.regression.*;
import com.ash.drishtiplatform.math.stats.series.Series;

import java.io.IOException;
import java.math.BigDecimal;
import java.math.MathContext;
import java.nio.file.*;
import java.util.*;
import java.util.function.Supplier;
import java.util.regex.*;

public class DrishtiMathVectors {
    static String twin;

    /** One vector file. */
    static final class VFile {
        final String name, source; final double rel, abs; final List<String> cases = new ArrayList<>();
        VFile(String name, String source, double rel, double abs) { this.name = name; this.source = source; this.rel = rel; this.abs = abs; }

        void add(String label, String fn, Object[] args, Supplier<Object> expect) { add(label, fn, args, null, expect, null); }

        void add(String label, String fn, Object[] args, Object[] then, Supplier<Object> expect, double[] tol) {
            StringBuilder b = new StringBuilder("{\"name\": ").append(str(label)).append(", \"fn\": ").append(str(fn)).append(", \"args\": ").append(json(args));
            if (then != null) { b.append(", \"then\": {\"method\": ").append(str((String) then[0])).append(", \"args\": ").append(json(Arrays.copyOfRange(then, 1, then.length))).append('}'); }
            Object v;
            try { v = expect.get(); } catch (RuntimeException e) { v = THROWS; }
            if (v == THROWS) { b.append(", \"throws\": true"); } else { b.append(", \"expect\": ").append(json(v)); }
            if (tol != null) { b.append(", \"tol\": {\"rel\": ").append(num(tol[0])).append(", \"abs\": ").append(num(tol[1])).append('}'); }
            cases.add(b.append('}').toString());
        }

        void write(Path dir) throws IOException {
            String body = "{\n  \"source\": " + str(source + " (" + twin + ")") + ",\n  \"tolerance\": {\"rel\": " + num(rel) + ", \"abs\": " + num(abs) + "},\n  \"cases\": [\n    "
                    + String.join(",\n    ", cases) + "\n  ]\n}\n";
            Files.writeString(dir.resolve(name), body);
            System.out.println(name + ": " + cases.size() + " cases");
        }
    }

    static final Object THROWS = new Object();

    static String str(String s) { return "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"") + "\""; }

    static String num(double d) {
        if (Double.isNaN(d)) { return "\"NaN\""; }
        if (Double.isInfinite(d)) { return d > 0 ? "\"Infinity\"" : "\"-Infinity\""; }
        if (d == Math.rint(d) && Math.abs(d) < 1e15) { return d == 0 && 1 / d < 0 ? "-0.0" : Long.toString((long) d); }
        return Double.toString(d);
    }

    static String json(Object o) {
        if (o == null) { return "null"; }
        if (o instanceof Double d) { return num(d); }
        if (o instanceof Integer || o instanceof Long) { return o.toString(); }
        if (o instanceof Boolean) { return o.toString(); }
        if (o instanceof String s) { return str(s); }
        if (o instanceof Enum<?> e) { return str(e.name()); }
        if (o instanceof double[] a) { StringJoiner j = new StringJoiner(", ", "[", "]"); for (double d : a) { j.add(num(d)); } return j.toString(); }
        if (o instanceof double[][] m) { StringJoiner j = new StringJoiner(", ", "{\"matrix\": [", "]}"); for (double[] r : m) { j.add(json(r)); } return j.toString(); }
        if (o instanceof Mat m) { return json(rows(m)); }
        if (o instanceof Object[] a) { StringJoiner j = new StringJoiner(", ", "[", "]"); for (Object e : a) { j.add(json(e)); } return j.toString(); }
        if (o instanceof Map<?, ?> m) { StringJoiner j = new StringJoiner(", ", "{", "}"); m.forEach((k, v) -> j.add(str(k.toString()) + ": " + json(v))); return j.toString(); }
        if (o instanceof Record r) {
            Map<String, Object> m = new LinkedHashMap<>();
            for (var c : r.getClass().getRecordComponents()) {
                try { Object v = c.getAccessor().invoke(r); m.put(c.getName(), v instanceof Long l ? (Object) l.doubleValue() : v); } catch (ReflectiveOperationException e) { throw new IllegalStateException(e); }
            }
            return json(m);
        }
        throw new IllegalArgumentException("cannot write " + o.getClass());
    }

    static double[][] rows(Mat m) { double[][] r = new double[m.rows()][m.cols()]; for (int i = 0; i < m.rows(); i++) { for (int j = 0; j < m.cols(); j++) { r[i][j] = m.get(i, j); } } return r; }

    static Vec v(double[] a) { return Vec.of(a); }

    /** Deterministic data: a SplitMix64 stream mapped to roughly normal values (sum of four uniforms), scaled. */
    static double[] data(long seed, int n, double centre, double scale) {
        long s = seed;
        double[] a = new double[n];
        for (int i = 0; i < n; i++) {
            double u = 0;
            for (int k = 0; k < 4; k++) { s += 0x9E3779B97F4A7C15L; long z = s; z = (z ^ (z >>> 30)) * 0xBF58476D1CE4E5B9L; z = (z ^ (z >>> 27)) * 0x94D049BB133111EBL; z ^= z >>> 31; u += (z >>> 11) * 0x1.0p-53; }
            a[i] = centre + scale * (u - 2) * 1.7320508075688772;
        }
        return a;
    }

    static double[] round(double[] a, double unit) { double[] r = a.clone(); for (int i = 0; i < r.length; i++) { r[i] = Math.rint(r[i] / unit) * unit; } return r; }

    static Object[] a(Object... x) { return x; }

    public static void main(String[] args) throws IOException {
        Path out = Paths.get(args[0]);
        Path tables = Paths.get(args[1]);
        twin = args[2];
        Files.createDirectories(out);
        stats().write(out);
        series().write(out);
        distributions().write(out);
        reference(tables).write(out);
        special(tables).write(out);
        twinless().write(out);
        additions().write(out);
    }

    static VFile stats() {
        VFile f = new VFile("stats.json", "computed by Drishti Math: Reduce, Moments, Quantiles, Covariance, Ranks, Regression", 1e-12, 0);
        double[] empty = {}, one = {4.25}, two = {3, -1}, d10 = data(1, 10, 0, 1), d50 = data(2, 50, 100, 15), big = data(3, 40, 1e9, 1);
        double[] ties = {3, 1, 4, 1, 5, 9, 2, 6, 5, 3, 5}, withNaN = {1, Double.NaN, 3}, withInf = {1, Double.POSITIVE_INFINITY, 3}, flat = {2, 2, 2, 2};
        double[] tied50 = round(data(4, 50, 0, 3), 1);
        Map<String, double[]> sets = new LinkedHashMap<>();
        sets.put("empty", empty); sets.put("one", one); sets.put("two", two); sets.put("ten", d10); sets.put("fifty", d50); sets.put("large mean", big);
        sets.put("ties", ties); sets.put("NaN", withNaN); sets.put("infinity", withInf); sets.put("constant", flat);
        for (var e : sets.entrySet()) {
            double[] x = e.getValue(); String n = e.getKey();
            f.add("sum " + n, "sum", a(x), () -> Reduce.sum(v(x)));
            f.add("summary " + n, "summary", a(x), () -> Moments.summary(v(x)));
            f.add("mean " + n, "mean", a(x), () -> Moments.mean(v(x)));
            for (int ddof = 0; ddof <= 2; ddof++) { int d = ddof; f.add("variance ddof " + d + " " + n, "variance", a(x, d), () -> Moments.variance(v(x), d)); }
            f.add("stdDev " + n, "stdDev", a(x, 1), () -> Moments.stdDev(v(x), 1));
            for (Bias b : Bias.values()) {
                f.add("skewness " + b + " " + n, "skewness", a(x, b), () -> Moments.skewness(v(x), b));
                f.add("excessKurtosis " + b + " " + n, "excessKurtosis", a(x, b), () -> Moments.excessKurtosis(v(x), b));
            }
            f.add("min " + n, "min", a(x), () -> Reduce.min(v(x)));
            f.add("max " + n, "max", a(x), () -> Reduce.max(v(x)));
            f.add("median " + n, "median", a(x), () -> Quantiles.median(v(x)));
            f.add("sorted " + n, "sorted", a(x), () -> Sorting.sorted(v(x)));
        }
        double[] ps = {0, 0.001, 0.01, 0.025, 0.1, 0.25, 0.5, 0.75, 0.9, 0.975, 0.99, 1};
        Map<String, double[]> qsets = new LinkedHashMap<>();
        qsets.put("one", one); qsets.put("two", two); qsets.put("ties", ties); qsets.put("fifty", d50); qsets.put("tied fifty", tied50);
        for (QuantileRule r : QuantileRule.values()) {
            for (var e : qsets.entrySet()) { double[] x = e.getValue(); f.add("quantiles " + r + " " + e.getKey(), "quantiles", a(x, ps, r), () -> Quantiles.quantiles(v(x), ps, r)); }
            f.add("quantile " + r + " 0.99 of fifty", "quantile", a(d50, 0.99, r), () -> Quantiles.quantile(v(d50), 0.99, r));
            double[] s = d50.clone(); Arrays.sort(s);
            f.add("quantileSorted " + r + " 0.3 of fifty", "quantileSorted", a(s, 0.3, r), () -> Quantiles.quantileSorted(v(s), 0.3, r));
        }
        f.add("quantile of no values refused", "quantile", a(empty, 0.5, "R7"), () -> Quantiles.quantile(v(empty), 0.5, QuantileRule.R7));
        f.add("quantile with NaN refused", "quantile", a(withNaN, 0.5, "R7"), () -> Quantiles.quantile(v(withNaN), 0.5, QuantileRule.R7));
        f.add("quantile p above 1 refused", "quantile", a(d10, 1.5, "R7"), () -> Quantiles.quantile(v(d10), 1.5, QuantileRule.R7));
        f.add("quantiles with NaN refused", "quantiles", a(withNaN, ps, "R1"), () -> Quantiles.quantiles(v(withNaN), ps, QuantileRule.R1));
        double[] y50 = data(5, 50, 3, 2), y10 = data(6, 10, -1, 0.5);
        for (int d = 0; d <= 1; d++) { int dd = d; f.add("covariance ddof " + d, "covariance", a(d50, y50, dd), () -> Covariance.covariance(v(d50), v(y50), dd)); }
        f.add("covariance n <= ddof", "covariance", a(one, one, 1), () -> Covariance.covariance(v(one), v(one), 1));
        f.add("covariance lengths differ", "covariance", a(d10, d50, 1), () -> Covariance.covariance(v(d10), v(d50), 1));
        f.add("correlation", "correlation", a(d50, y50), () -> Covariance.correlation(v(d50), v(y50)));
        f.add("correlation ten", "correlation", a(d10, y10), () -> Covariance.correlation(v(d10), v(y10)));
        f.add("correlation of a constant", "correlation", a(flat, new double[] {1, 2, 3, 4}), () -> Covariance.correlation(v(flat), v(new double[] {1, 2, 3, 4})));
        double[] p = new double[50]; for (int i = 0; i < 50; i++) { p[i] = d50[i] * 0.5 + y50[i]; }
        double[][] m = new double[50][]; for (int i = 0; i < 50; i++) { m[i] = new double[] {d50[i], y50[i], p[i], tied50[i]}; }
        for (int d = 0; d <= 1; d++) { int dd = d; f.add("covarianceMatrix ddof " + d, "covarianceMatrix", a(m, dd), () -> Covariance.covarianceMatrix(Mat.ofRows(m), dd)); }
        f.add("correlationMatrix", "correlationMatrix", a((Object) m), () -> Covariance.correlationMatrix(Mat.ofRows(m)));
        for (TieRule t : new TieRule[] {TieRule.AVERAGE, TieRule.MIN, TieRule.MAX}) { f.add("rank " + t, "rank", a(ties, t), () -> Ranks.rank(v(ties), t)); }
        f.add("rank with NaN refused", "rank", a(withNaN, "AVERAGE"), () -> Ranks.rank(v(withNaN), TieRule.AVERAGE));
        f.add("spearman", "spearman", a(d50, tied50), () -> Ranks.spearman(v(d50), v(tied50)));
        double[] w50 = data(7, 50, 2, 0.5);
        for (int i = 0; i < w50.length; i++) { w50[i] = Math.abs(w50[i]); }
        f.add("weightedMean", "weightedMean", a(d50, w50), () -> Moments.weightedMean(v(d50), v(w50)));
        for (WeightKind k : WeightKind.values()) { f.add("weightedVariance " + k, "weightedVariance", a(d50, w50, k, 1), () -> Moments.weightedVariance(v(d50), v(w50), k, 1)); }
        double[][] xr = new double[50][]; for (int i = 0; i < 50; i++) { xr[i] = new double[] {d50[i], tied50[i]}; }
        double[] yr = new double[50]; for (int i = 0; i < 50; i++) { yr[i] = 2 + 0.3 * d50[i] - 1.1 * tied50[i] + y50[i]; }
        for (boolean ic : new boolean[] {true, false}) { f.add("ols intercept " + ic, "ols", a(xr, yr, ic), () -> fit(Regression.ols(Mat.ofRows(xr), v(yr), ic))); }
        return f;
    }

    /** The fit's fields the browser library returns (observations as a number). */
    static Map<String, Object> fit(RegressionFit r) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("coefficients", r.coefficients()); m.put("standardErrors", r.standardErrors()); m.put("tStatistics", r.tStatistics()); m.put("pValues", r.pValues());
        m.put("rSquared", r.rSquared()); m.put("adjustedRSquared", r.adjustedRSquared()); m.put("residualVariance", r.residualVariance());
        m.put("observations", (double) r.observations()); m.put("degreesOfFreedom", r.degreesOfFreedom()); m.put("intercept", r.intercept());
        return m;
    }

    static VFile series() {
        VFile f = new VFile("series.json", "computed by Drishti Math: Series and Interpolate", 1e-12, 0);
        double[] x = data(11, 30, 50, 4), r = data(12, 40, 0, 0.01), withNaN = {1, 2, Double.NaN, 4};
        for (double al : new double[] {0.3, 1}) { f.add("ewma " + al, "ewma", a(x, al), () -> Series.ewma(v(x), al)); }
        f.add("ewma propagates NaN", "ewma", a(withNaN, 0.5), () -> Series.ewma(v(withNaN), 0.5));
        f.add("ewma alpha 0 refused", "ewma", a(x, 0.0), () -> Series.ewma(v(x), 0));
        f.add("ewmaVariance from the first returns", "ewmaVariance", a(r, 0.94, Double.NaN), () -> Series.ewmaVariance(v(r), 0.94, Double.NaN));
        f.add("ewmaVariance from an initial", "ewmaVariance", a(r, 0.97, 1e-4), () -> Series.ewmaVariance(v(r), 0.97, 1e-4));
        f.add("ewmaVariance lambda 1 refused", "ewmaVariance", a(r, 1.0, Double.NaN), () -> Series.ewmaVariance(v(r), 1, Double.NaN));
        int[][] lo = {{1, 1}, {2, 2}, {1, 0}, {5, 9}};
        for (int[] l : lo) { f.add("difference lag " + l[0] + " order " + l[1], "difference", a(x, l[0], l[1]), () -> Series.difference(v(x), l[0], l[1])); }
        f.add("difference lag 0 refused", "difference", a(x, 0, 1), () -> Series.difference(v(x), 0, 1));
        for (int w : new int[] {1, 5, 7, 30}) {
            f.add("rollingMean " + w, "rollingMean", a(x, w), () -> Series.rollingMean(v(x), w));
            f.add("rollingVariance " + w + " ddof 0", "rollingVariance", a(x, w, 0), () -> Series.rollingVariance(v(x), w, 0));
            f.add("rollingMax " + w, "rollingMax", a(x, w), () -> Series.rollingMax(v(x), w));
            f.add("rollingMin " + w, "rollingMin", a(x, w), () -> Series.rollingMin(v(x), w));
        }
        f.add("rollingVariance 5 ddof 1", "rollingVariance", a(x, 5, 1), () -> Series.rollingVariance(v(x), 5, 1));
        f.add("rollingVariance ddof = w refused", "rollingVariance", a(x, 5, 5), () -> Series.rollingVariance(v(x), 5, 5));
        f.add("rollingMean window too long refused", "rollingMean", a(x, 31), () -> Series.rollingMean(v(x), 31));
        f.add("rollingMean NaN refused", "rollingMean", a(withNaN, 2), () -> Series.rollingMean(v(withNaN), 2));
        double[] nx = {0, 0.5, 1, 2, 3.5, 5, 7}, ny = {1.0, 1.4, 1.1, 2.5, 2.4, 3.9, 3.0}, pos = {0.95, 0.97, 0.99, 1.02, 1.0, 1.05, 1.1};
        double[] in = {0, 0.25, 0.5, 0.8, 1.5, 2.9, 3.5, 4.2, 6.1, 7}, all = {-1, 0, 0.25, 0.8, 2.9, 6.1, 7, 8.5};
        for (InterpolationKind k : InterpolationKind.values()) {
            double[] yy = k == InterpolationKind.LOG_LINEAR ? pos : ny;
            for (Extrapolation e : Extrapolation.values()) {
                double[] pts = e == Extrapolation.ERROR ? in : all;
                f.add("curve " + k + " " + e, "curve", a(nx, yy, k, e), new Object[] {"values", pts}, () -> Interpolate.curve(v(nx), v(yy), k, e).values(v(pts)), null);
            }
            double[] x2 = {1, 3}, y2 = {2, 5}, x3 = {1, 2, 4}, y3 = {2, 1, 5}, p23 = {0, 1.5, 2.5, 3.9, 5};
            if (k != InterpolationKind.LOG_LINEAR) {
                f.add("curve " + k + " two nodes", "curve", a(x2, y2, k, Extrapolation.LINEAR), new Object[] {"values", p23}, () -> Interpolate.curve(v(x2), v(y2), k, Extrapolation.LINEAR).values(v(p23)), null);
                f.add("curve " + k + " three nodes", "curve", a(x3, y3, k, Extrapolation.LINEAR), new Object[] {"values", p23}, () -> Interpolate.curve(v(x3), v(y3), k, Extrapolation.LINEAR).values(v(p23)), null);
            }
        }
        f.add("curve outside refused", "curve", a(nx, ny, "LINEAR", "ERROR"), new Object[] {"value", 7.5}, () -> Interpolate.curve(v(nx), v(ny), InterpolationKind.LINEAR, Extrapolation.ERROR).value(7.5), null);
        f.add("curve unsorted nodes refused", "curve", a(new double[] {0, 2, 1}, new double[] {1, 2, 3}, "LINEAR", "FLAT"), () -> Interpolate.curve(v(new double[] {0, 2, 1}), v(new double[] {1, 2, 3}), InterpolationKind.LINEAR, Extrapolation.FLAT));
        f.add("curve one node refused", "curve", a(new double[] {0}, new double[] {1}, "LINEAR", "FLAT"), () -> Interpolate.curve(v(new double[] {0}), v(new double[] {1}), InterpolationKind.LINEAR, Extrapolation.FLAT));
        f.add("curve log-linear needs positive values", "curve", a(nx, new double[] {1, 2, -1, 3, 4, 5, 6}, "LOG_LINEAR", "FLAT"), () -> Interpolate.curve(v(nx), v(new double[] {1, 2, -1, 3, 4, 5, 6}), InterpolationKind.LOG_LINEAR, Extrapolation.FLAT));
        return f;
    }

    static Distribution dist(String name, double[] p) {
        return switch (name) {
            case "normal" -> Distributions.normal(p[0], p[1]);
            case "lognormal" -> Distributions.lognormal(p[0], p[1]);
            case "studentT" -> Distributions.studentT(p[0]);
            case "chiSquared" -> Distributions.chiSquared(p[0]);
            case "exponential" -> Distributions.exponential(p[0]);
            default -> throw new IllegalArgumentException(name);
        };
    }

    static Object[] box(double[] p) { Object[] o = new Object[p.length]; for (int i = 0; i < p.length; i++) { o[i] = p[i]; } return o; }

    static VFile distributions() {
        VFile f = new VFile("distributions.json", "computed by Drishti Math: Distributions (density, distribution, survival 1e-12; quantile 1e-11)", 1e-12, 0);
        Object[][] ds = {{"normal", new double[] {0.5, 2}}, {"normal", new double[] {0, 1}}, {"lognormal", new double[] {0.1, 0.4}}, {"studentT", new double[] {1}},
            {"studentT", new double[] {2}}, {"studentT", new double[] {3.5}}, {"studentT", new double[] {10}}, {"studentT", new double[] {100}}, {"chiSquared", new double[] {0.5}},
            {"chiSquared", new double[] {1}}, {"chiSquared", new double[] {4}}, {"chiSquared", new double[] {30}}, {"exponential", new double[] {2}}};
        double[] xs = {-4, -1.5, -0.2, 0, 0.3, 1, 2.5, 6, 40}, ps = {1e-8, 0.001, 0.01, 0.05, 0.3, 0.5, 0.8, 0.95, 0.99, 0.999};
        double[] qtol = {1e-11, 0};
        for (Object[] d : ds) {
            String n = (String) d[0]; double[] p = (double[]) d[1]; Distribution D = dist(n, p); String id = n + Arrays.toString(p);
            for (double x : xs) {
                f.add(id + " pdf " + x, n, box(p), new Object[] {"pdf", x}, () -> D.pdf(x), null);
                f.add(id + " cdf " + x, n, box(p), new Object[] {"cdf", x}, () -> D.cdf(x), null);
                f.add(id + " survival " + x, n, box(p), new Object[] {"survival", x}, () -> D.survival(x), null);
            }
            for (double q : ps) { f.add(id + " quantile " + q + " (tolerance 1e-11: the twin's quantile accuracy)", n, box(p), new Object[] {"quantile", q}, () -> D.quantile(q), qtol); }
            f.add(id + " mean", n, box(p), new Object[] {"mean"}, D::mean, null);
            f.add(id + " variance", n, box(p), new Object[] {"variance"}, D::variance, null);
            f.add(id + " quantile above 1 is NaN", n, box(p), new Object[] {"quantile", 1.5}, () -> D.quantile(1.5), null);
        }
        f.add("normal sigma 0 refused", "normal", a(0.0, 0.0), () -> Distributions.normal(0, 0));
        f.add("studentT nu 0 refused", "studentT", a(0.0), () -> Distributions.studentT(0));
        return f;
    }

    static final Pattern FIELD = Pattern.compile("\"(\\w+)\":(\"[^\"]*\"|\\[[^\\]]*\\]|[^,}]+)");

    static Map<String, String> parse(String line) { Map<String, String> m = new HashMap<>(); Matcher k = FIELD.matcher(line); while (k.find()) { m.put(k.group(1), k.group(2)); } return m; }

    static double tnum(String s) { s = s.trim().replace("\"", ""); return switch (s) { case "NaN" -> Double.NaN; case "Infinity", "inf" -> Double.POSITIVE_INFINITY; case "-Infinity", "-inf" -> Double.NEGATIVE_INFINITY; default -> Double.parseDouble(s); }; }

    static double[] tarr(String s) { String b = s.substring(1, s.length() - 1).trim(); if (b.isEmpty()) { return new double[0]; } String[] p = b.split(","); double[] a = new double[p.length]; for (int i = 0; i < p.length; i++) { a[i] = tnum(p[i]); } return a; }

    static VFile reference(Path tables) throws IOException {
        VFile f = new VFile("distributions-reference.json", "Drishti Math's reference table distributions.jsonl (40-digit values), as it is; quantile 1e-11", 1e-12, 0);
        Set<String> mine = Set.of("normal", "lognormal", "studentT", "chiSquared", "exponential");
        double[] qtol = {1e-11, 1e-14};
        for (String line : Files.readAllLines(tables.resolve("distributions.jsonl"))) {
            Map<String, String> m = parse(line); String d = m.get("d").replace("\"", "");
            if (!mine.contains(d)) { continue; }
            double[] p = tarr(m.get("p")); String fn = m.get("f").replace("\"", ""); double x = tnum(m.get("x")); double want = tnum(m.get("v"));
            if (Math.abs(want) < 1e-300) { continue; }   // as the twin's own test: values below the double range are not compared
            boolean q = fn.equals("quantile");
            f.add(d + Arrays.toString(p) + " " + fn + " " + x + (q ? " (tolerance 1e-11 relative, 1e-14 absolute near zero: the twin's quantile accuracy)" : ""), d, box(p), new Object[] {fn, x}, () -> want, q ? qtol : null);
        }
        return f;
    }

    static VFile special(Path tables) throws IOException {
        VFile f = new VFile("special.json", "Drishti Math's reference table special.jsonl (40-digit values), as it is, and Special at further points", 1e-13, 5e-15);
        Map<String, String> names = Map.of("lnGamma", "lnGamma", "gamma", "gamma", "lnBeta", "lnBeta", "erf", "erf", "erfc", "erfc", "normalCdf", "normalCdf",
            "normalQuantile", "normalQuantile", "gammaP", "regularizedGammaP", "gammaQ", "regularizedGammaQ", "beta", "regularizedBeta");
        for (String line : Files.readAllLines(tables.resolve("special.jsonl"))) {
            Map<String, String> m = parse(line); String t = m.get("f").replace("\"", "");
            if (!names.containsKey(t)) { continue; }
            double[] ar = tarr(m.get("a")); double want = tnum(m.get("v"));
            boolean loose = t.equals("gamma") || t.equals("beta");
            f.add(t + Arrays.toString(ar) + (loose ? " (tolerance 1e-12: the twin's accuracy for " + t + ")" : ""), names.get(t), box(ar), null, () -> want, loose ? new double[] {1e-12, 0} : null);
        }
        double[] zs = {-3, -0.7, 0.01, 0.4, 1.3, 2.2, 3.1, 5.5};
        for (double z : zs) {
            f.add("erf " + z, "erf", a(z), () -> Special.erf(z));
            f.add("erfc " + z, "erfc", a(z), () -> Special.erfc(z));
            f.add("normalCdf " + z, "normalCdf", a(z), () -> Special.normalCdf(z));
        }
        f.add("normalQuantile above 1 is NaN", "normalQuantile", a(1.5), () -> Special.normalQuantile(1.5));
        f.add("normalQuantile 0", "normalQuantile", a(0.0), () -> Special.normalQuantile(0));
        f.add("normalQuantile 1", "normalQuantile", a(1.0), () -> Special.normalQuantile(1));
        return f;
    }

    // ---- twin-less functions: exact BigDecimal references ----
    static final MathContext MC = new MathContext(40);

    static double[] bdReturns(double[] p, boolean log) {
        double[] r = new double[Math.max(0, p.length - 1)];
        for (int i = 0; i < r.length; i++) {
            BigDecimal q = new BigDecimal(p[i + 1]).divide(new BigDecimal(p[i]), MC);
            double g = q.subtract(BigDecimal.ONE, MC).doubleValue();
            r[i] = log ? Math.log1p(g) : g;
        }
        return r;
    }

    static double[] bdCumsum(double[] x) { double[] c = new double[x.length]; BigDecimal s = BigDecimal.ZERO; for (int i = 0; i < x.length; i++) { s = s.add(new BigDecimal(x[i])); c[i] = s.doubleValue(); } return c; }

    static double[] bdCumret(double[] r) { double[] c = new double[r.length]; BigDecimal s = BigDecimal.ONE; for (int i = 0; i < r.length; i++) { s = s.multiply(BigDecimal.ONE.add(new BigDecimal(r[i])), MC); c[i] = s.subtract(BigDecimal.ONE, MC).doubleValue(); } return c; }

    static Map<String, Object> bdDrawdown(double[] x, boolean abs) {
        double[] dd = new double[x.length]; double hi = Double.NEGATIVE_INFINITY; int hiAt = -1, peak = -1, trough = -1; BigDecimal worst = BigDecimal.ZERO;
        for (int i = 0; i < x.length; i++) {
            if (x[i] > hi) { hi = x[i]; hiAt = i; }
            BigDecimal d = abs ? new BigDecimal(x[i]).subtract(new BigDecimal(hi)) : new BigDecimal(x[i]).divide(new BigDecimal(hi), MC).subtract(BigDecimal.ONE);
            dd[i] = d.doubleValue();
            if (d.compareTo(worst) < 0) { worst = d; peak = hiAt; trough = i; }
        }
        Map<String, Object> m = new LinkedHashMap<>(); m.put("drawdown", dd); m.put("maxDrawdown", worst.doubleValue()); m.put("peak", (double) peak); m.put("trough", (double) trough); return m;
    }

    static double[] bdResample(double[] t, double[] y, double[] at, boolean prev) {
        double[] o = new double[at.length];
        for (int k = 0; k < at.length; k++) {
            double x = at[k];
            if (t.length == 0 || !(x >= t[0] && x <= t[t.length - 1])) { o[k] = Double.NaN; continue; }
            int i = 0; while (i + 1 < t.length && t[i + 1] <= x) { i++; }
            if (prev || t[i] == x || i == t.length - 1) { o[k] = y[i]; continue; }
            BigDecimal w = new BigDecimal(x).subtract(new BigDecimal(t[i])).divide(new BigDecimal(t[i + 1]).subtract(new BigDecimal(t[i])), MC);
            o[k] = new BigDecimal(y[i]).add(w.multiply(new BigDecimal(y[i + 1]).subtract(new BigDecimal(y[i])), MC), MC).doubleValue();
        }
        return o;
    }

    static Map<String, Object> bdHistogram(double[] x, int bins, double lo, double hi) {
        boolean own = Double.isNaN(lo) || Double.isNaN(hi);
        if (Double.isNaN(lo)) { lo = Arrays.stream(x).min().orElseThrow(); }
        if (Double.isNaN(hi)) { hi = Arrays.stream(x).max().orElseThrow(); }
        if (lo == hi && own) { lo -= 0.5; hi += 0.5; }
        double w = (hi - lo) / bins; double[] edges = new double[bins + 1]; for (int i = 0; i <= bins; i++) { edges[i] = i == bins ? hi : lo + i * w; }
        double[] counts = new double[bins]; int out = 0;
        for (double v : x) { if (v < lo || v > hi) { out++; continue; } int b = bins - 1; for (int i = 0; i < bins; i++) { if (v < edges[i + 1]) { b = i; break; } } counts[b]++; }
        Map<String, Object> m = new LinkedHashMap<>(); m.put("edges", edges); m.put("counts", counts); m.put("outside", (double) out); return m;
    }

    /** The server additions (M-1): no server twin yet; the server's own tests compare against this file, then the twin computes it here. */
    static VFile additions() {
        VFile f = new VFile("additions.json", "SERVER ADDITIONS, NO SERVER TWIN YET: exact BigDecimal references written in the generator (returns, cumulative figures, drawdown, resampling, histogram); the server's maths compares against this file, and computes it once it has the functions", 1e-12, 0);
        double[] p = data(21, 25, 100, 3), r = data(22, 25, 0.001, 0.02), pnl = data(23, 25, 0, 5), empty = {};
        f.add("relativeChanges", "relativeChanges", a(p), () -> bdReturns(p, false));
        f.add("logChanges", "logChanges", a(p), () -> bdReturns(p, true));
        f.add("relativeChanges of one price", "relativeChanges", a(new double[] {5}), () -> new double[0]);
        f.add("logChanges of one price", "logChanges", a(new double[] {5}), () -> new double[0]);
        f.add("relativeChanges of a zero price refused", "relativeChanges", a(new double[] {5, 0, 2}), () -> THROWS);
        f.add("relativeChanges of an infinite price refused", "relativeChanges", a(new double[] {5, Double.POSITIVE_INFINITY}), () -> THROWS);
        f.add("logChanges of a negative price refused", "logChanges", a(new double[] {5, -1}), () -> THROWS);
        f.add("cumulativeSum", "cumulativeSum", a(pnl), () -> bdCumsum(pnl));
        f.add("cumulativeSum of no values", "cumulativeSum", a(empty), () -> new double[0]);
        f.add("cumulativeReturns", "cumulativeReturns", a(r), () -> bdCumret(r));
        f.add("cumulativeReturns through -100% stays at -100%", "cumulativeReturns", a(new double[] {0.1, -1, 0.5}), () -> bdCumret(new double[] {0.1, -1, 0.5}));
        f.add("cumulativeReturns below -100% refused", "cumulativeReturns", a(new double[] {0.1, -1.5}), () -> THROWS);
        f.add("drawdown relative", "drawdown", a(p, false), () -> bdDrawdown(p, false));
        double[] cum = bdCumsum(pnl);
        f.add("drawdown absolute", "drawdown", a(cum, true), () -> bdDrawdown(cum, true));
        f.add("drawdown of a rising series", "drawdown", a(new double[] {1, 2, 3}, false), () -> bdDrawdown(new double[] {1, 2, 3}, false));
        f.add("drawdown absolute of no values", "drawdown", a(empty, true), () -> bdDrawdown(empty, true));
        f.add("drawdown relative of a negative value refused", "drawdown", a(new double[] {1, -2}, false), () -> THROWS);
        double[] t = {0, 1, 2, 4, 7}, y = {10, 12, 11, 15, 9}, at = {-1, 0, 0.5, 2, 3, 6.5, 7, 8};
        f.add("resample LINEAR", "resample", a(t, y, at, "LINEAR"), () -> bdResample(t, y, at, false));
        f.add("resample PREVIOUS", "resample", a(t, y, at, "PREVIOUS"), () -> bdResample(t, y, at, true));
        double[] one = {5}, oneY = {1}, around = {4, 5, 6};
        f.add("resample LINEAR of one observation", "resample", a(one, oneY, around, "LINEAR"), () -> bdResample(one, oneY, around, false));
        f.add("resample of no observations", "resample", a(empty, empty, around, "PREVIOUS"), () -> bdResample(empty, empty, around, true));
        f.add("resample unsorted times refused", "resample", a(new double[] {0, 2, 1}, new double[] {1, 2, 3}, at, "LINEAR"), () -> THROWS);
        f.add("histogram own range", "histogram", a(pnl, 6, Double.NaN, Double.NaN), () -> bdHistogram(pnl, 6, Double.NaN, Double.NaN));
        f.add("histogram given range", "histogram", a(pnl, 4, -5.0, 5.0), () -> bdHistogram(pnl, 4, -5, 5));
        f.add("histogram of one repeated value", "histogram", a(new double[] {2, 2, 2}, 2, Double.NaN, Double.NaN), () -> bdHistogram(new double[] {2, 2, 2}, 2, Double.NaN, Double.NaN));
        f.add("histogram: hi falls in the last bin", "histogram", a(new double[] {0, 4, 8}, 2, 0.0, 8.0), () -> bdHistogram(new double[] {0, 4, 8}, 2, 0, 8));
        f.add("histogram with NaN refused", "histogram", a(new double[] {1, Double.NaN}, 2, Double.NaN, Double.NaN), () -> THROWS);
        return f;
    }

    static VFile twinless() {
        VFile f = new VFile("twinless.json", "NO SERVER TWIN: exact references written in the generator (the array helpers)", 1e-12, 0);
        double[] empty = {};
        double[] mixed = {3, -0.0, 0.0, Double.NaN, -2};
        f.add("f64 of a list", "f64", a(mixed), () -> mixed);
        f.add("hasNaN", "hasNaN", a(mixed), () -> true);
        f.add("hasNaN of no values", "hasNaN", a(empty), () -> false);
        double[][] m2 = {{1, 2, 3}, {4, 5, 6}};
        f.add("asMatrix of rows", "asMatrix", a((Object) m2), () -> m2);
        f.add("asMatrix of ragged rows refused", "asMatrix", a((Object) new Object[] {new double[] {1, 2}, new double[] {3}}), () -> THROWS);
        return f;
    }
}
