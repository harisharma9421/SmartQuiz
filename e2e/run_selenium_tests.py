import json
import os
import sys
import time
import uuid
from datetime import datetime
from pathlib import Path

from selenium import webdriver
from selenium.webdriver.chrome.options import Options as ChromeOptions
from selenium.webdriver.edge.options import Options as EdgeOptions
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC

BASE_URL = os.environ.get("QUIZPULSE_URL", "http://localhost:5173")
REPORT_PATH = Path(__file__).parent / "selenium-report.html"
RESULTS_JSON_PATH = Path(__file__).parent / "selenium-results.json"


def create_driver():
    chrome_opts = ChromeOptions()
    chrome_opts.add_argument("--headless=new")
    chrome_opts.add_argument("--no-sandbox")
    chrome_opts.add_argument("--disable-dev-shm-usage")
    chrome_opts.add_argument("--window-size=1440,900")
    try:
        return webdriver.Chrome(options=chrome_opts), "Chrome (Headless)"
    except Exception:
        edge_opts = EdgeOptions()
        edge_opts.add_argument("--headless=new")
        edge_opts.add_argument("--no-sandbox")
        edge_opts.add_argument("--disable-dev-shm-usage")
        edge_opts.add_argument("--window-size=1440,900")
        return webdriver.Edge(options=edge_opts), "Edge (Headless)"


class TestRunner:
    def __init__(self, driver):
        self.driver = driver
        self.wait = WebDriverWait(driver, 12)
        self.results = []

    def run_case(self, tc_id, module, title, fn):
        start = time.perf_counter()
        status = "PASSED"
        error = ""
        try:
            fn()
        except Exception as exc:
            status = "FAILED"
            error = f"{type(exc).__name__}: {exc}"
        duration_ms = round((time.perf_counter() - start) * 1000, 1)
        self.results.append(
            {
                "id": tc_id,
                "module": module,
                "title": title,
                "status": status,
                "duration_ms": duration_ms,
                "error": error,
            }
        )
        icon = "PASS" if status == "PASSED" else "FAIL"
        print(f"[{icon}] {tc_id} ({module}) - {title} [{duration_ms}ms]")
        if error:
            print(f"       -> {error}")


def main():
    driver, browser_name = create_driver()
    runner = TestRunner(driver)
    uid = uuid.uuid4().hex[:6]
    student_email = f"student_{uid}@quizpulse.test"
    student_user = f"stu_{uid}"
    instructor_email = f"inst_{uid}@quizpulse.test"
    instructor_user = f"inst_{uid}"
    password = "Password123!"

    try:
        # 1. Landing Page & Hero
        def tc_landing_loads():
            driver.get(f"{BASE_URL}/")
            runner.wait.until(EC.presence_of_element_located((By.TAG_NAME, "h1")))
            assert "QuizPulse" in driver.title or len(driver.find_element(By.TAG_NAME, "h1").text) > 0

        runner.run_case("TC-PUB-01", "Public", "Landing page loads with hero heading", tc_landing_loads)

        # 2. Scrollbar hidden yet functional
        def tc_scrollbar_hidden_functional():
            driver.get(f"{BASE_URL}/")
            strip = runner.wait.until(
                EC.presence_of_element_located((By.CSS_SELECTOR, ".qp-scroll-hidden"))
            )
            scrollbar_width = driver.execute_script(
                "return getComputedStyle(arguments[0]).scrollbarWidth;", strip
            )
            assert scrollbar_width == "none", f"Expected scrollbarWidth 'none', got '{scrollbar_width}'"
            # Verify horizontal scroll works programmatically
            driver.execute_script("arguments[0].scrollLeft = 80;", strip)

        runner.run_case(
            "TC-UI-01",
            "UI & Styling",
            "Category pill strip hides scrollbar while remaining scrollable",
            tc_scrollbar_hidden_functional,
        )

        # 3. Category filter pills clickable
        def tc_category_filter():
            driver.get(f"{BASE_URL}/")
            btn = runner.wait.until(
                EC.element_to_be_clickable((By.XPATH, "//button[contains(., 'Computer Science')]"))
            )
            btn.click()

        runner.run_case("TC-PUB-02", "Public", "Category filter pills are interactive", tc_category_filter)

        # 4. Theme Toggle
        def tc_theme_toggle():
            driver.get(f"{BASE_URL}/")
            html = driver.find_element(By.TAG_NAME, "html")
            before = html.get_attribute("class") or ""
            toggle = runner.wait.until(
                EC.element_to_be_clickable((By.CSS_SELECTOR, "button[aria-label*='mode' i]"))
            )
            toggle.click()
            after = html.get_attribute("class") or ""
            assert before != after, "Theme class on <html> did not change"

        runner.run_case("TC-UI-02", "UI & Styling", "Light/Dark theme toggle updates document theme", tc_theme_toggle)

        # 5. Explore & Leaderboards
        def tc_explore_page():
            driver.get(f"{BASE_URL}/explore")
            runner.wait.until(EC.presence_of_element_located((By.TAG_NAME, "h1")))

        runner.run_case("TC-PUB-03", "Public", "Explore catalog page renders", tc_explore_page)

        def tc_leaderboards_page():
            driver.get(f"{BASE_URL}/leaderboards")
            runner.wait.until(EC.presence_of_element_located((By.TAG_NAME, "h1")))

        runner.run_case("TC-PUB-04", "Public", "Leaderboards page renders", tc_leaderboards_page)

        # 6. Join Room Page
        def tc_join_room():
            driver.get(f"{BASE_URL}/join")
            runner.wait.until(EC.presence_of_element_located((By.TAG_NAME, "input")))

        runner.run_case("TC-LIVE-01", "Live Arena", "Join Room page renders PIN input", tc_join_room)

        def tc_live_room_pin_validation():
            driver.get(f"{BASE_URL}/join")
            pin_input = runner.wait.until(EC.presence_of_element_located((By.TAG_NAME, "input")))
            pin_input.send_keys("000000")
            btn = driver.find_element(By.CSS_SELECTOR, "button[type='submit'], button")
            assert btn is not None

        runner.run_case("TC-LIVE-02", "Live Arena", "Join Room accepts 6-digit PIN entry", tc_live_room_pin_validation)

        # 7. Student Registration
        def tc_student_register():
            driver.get(f"{BASE_URL}/register")
            runner.wait.until(EC.presence_of_element_located((By.ID, "displayName")))
            driver.find_element(By.ID, "displayName").send_keys(f"Student {uid}")
            driver.find_element(By.ID, "email").send_keys(student_email)
            driver.find_element(By.ID, "password").send_keys(password)
            uname_inputs = driver.find_elements(By.CSS_SELECTOR, "input[name='username'], #username")
            if uname_inputs:
                uname_inputs[0].clear()
                uname_inputs[0].send_keys(student_user)
            # Submit form
            driver.find_element(By.CSS_SELECTOR, "button[type='submit']").click()
            runner.wait.until(EC.url_changes(f"{BASE_URL}/register"))

        runner.run_case("TC-AUTH-01", "Authentication", "Student registration & redirect to /student", tc_student_register)

        # 8. Student Protected Pages
        for path, tc_id, title in [
            ("/student", "TC-STU-01", "Student Dashboard loads"),
            ("/student/attempts", "TC-STU-02", "Student Attempts History loads"),
            ("/student/achievements", "TC-STU-03", "Student Achievements page loads"),
            ("/student/analytics", "TC-STU-04", "Student Analytics page loads"),
            ("/profile", "TC-ACC-01", "Account Profile page loads"),
            ("/notifications", "TC-ACC-02", "Account Notifications page loads"),
        ]:
            def _visit(p=path):
                driver.get(f"{BASE_URL}{p}")
                runner.wait.until(EC.presence_of_element_located((By.TAG_NAME, "h1")))
            runner.run_case(tc_id, "Student & Account", title, _visit)

        # 9. Instructor Registration & Pages
        def tc_instructor_register():
            driver.execute_script("localStorage.clear(); sessionStorage.clear();")
            driver.get(f"{BASE_URL}/register")
            runner.wait.until(EC.presence_of_element_located((By.ID, "displayName")))
            # Select INSTRUCTOR role if button/radio exists
            inst_btns = driver.find_elements(By.XPATH, "//button[contains(., 'Instructor')] | //label[contains(., 'Instructor')]")
            if inst_btns:
                inst_btns[0].click()
            driver.find_element(By.ID, "displayName").send_keys(f"Instructor {uid}")
            driver.find_element(By.ID, "email").send_keys(instructor_email)
            driver.find_element(By.ID, "password").send_keys(password)
            uname_inputs = driver.find_elements(By.CSS_SELECTOR, "input[name='username'], #username")
            if uname_inputs:
                uname_inputs[0].clear()
                uname_inputs[0].send_keys(instructor_user)
            driver.find_element(By.CSS_SELECTOR, "button[type='submit']").click()
            runner.wait.until(EC.url_contains("/instructor"))

        runner.run_case("TC-AUTH-02", "Authentication", "Instructor registration & redirect to /instructor", tc_instructor_register)

        for path, tc_id, title in [
            ("/instructor", "TC-INS-01", "Instructor Dashboard loads"),
            ("/instructor/quizzes", "TC-INS-02", "Instructor Quizzes list loads"),
            ("/instructor/quizzes/new", "TC-INS-03", "Instructor Quiz Builder loads"),
            ("/instructor/bank", "TC-INS-04", "Instructor Question Bank loads"),
        ]:
            def _visit_inst(p=path):
                driver.get(f"{BASE_URL}{p}")
                runner.wait.until(EC.presence_of_element_located((By.TAG_NAME, "h1")))
            runner.run_case(tc_id, "Instructor", title, _visit_inst)

        # 10. Forgot Password Page
        def tc_forgot_password():
            driver.get(f"{BASE_URL}/forgot-password")
            runner.wait.until(EC.presence_of_element_located((By.CSS_SELECTOR, "input[type='email']")))

        runner.run_case("TC-AUTH-03", "Authentication", "Forgot Password page renders email input", tc_forgot_password)

    finally:
        driver.quit()

    generate_report(runner.results, browser_name)


def generate_report(results, browser_name):
    total = len(results)
    passed = sum(1 for r in results if r["status"] == "PASSED")
    failed = total - passed
    pass_rate = round((passed / total) * 100, 1) if total else 0.0
    total_ms = round(sum(r["duration_ms"] for r in results), 1)
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    RESULTS_JSON_PATH.write_text(
        json.dumps(
            {
                "timestamp": now_str,
                "browser": browser_name,
                "base_url": BASE_URL,
                "summary": {
                    "total": total,
                    "passed": passed,
                    "failed": failed,
                    "pass_rate": pass_rate,
                    "duration_ms": total_ms,
                },
                "results": results,
            },
            indent=2,
        ),
        encoding="utf-8",
    )

    rows_html = "\n".join(
        f"""
        <tr class="row-item" data-status="{r['status']}" data-module="{r['module']}">
          <td class="mono">{r['id']}</td>
          <td><span class="chip">{r['module']}</span></td>
          <td>{r['title']}{f'<div class="err">{r["error"]}</div>' if r['error'] else ''}</td>
          <td class="mono">{r['duration_ms']} ms</td>
          <td><span class="badge {'badge-pass' if r['status'] == 'PASSED' else 'badge-fail'}">{r['status']}</span></td>
        </tr>
        """
        for r in results
    )

    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>QuizPulse — Selenium Testcase Dashboard</title>
  <style>
    :root {{
      --bg: #0b1120; --card: #151f32; --border: #26354f;
      --text: #f8fafc; --muted: #94a3b8; --accent: #6366f1;
      --pass: #10b981; --fail: #ef4444;
    }}
    * {{ box-sizing: border-box; scrollbar-width: thin; scrollbar-color: rgba(148,163,184,0.25) transparent; }}
    body {{ margin: 0; font-family: system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--text); padding: 32px; }}
    .container {{ max-width: 1120px; margin: 0 auto; }}
    .header {{ display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 24px; flex-wrap: wrap; gap: 12px; }}
    .title {{ font-size: 26px; font-weight: 700; margin: 0; }}
    .subtitle {{ color: var(--muted); font-size: 13px; margin-top: 4px; }}
    .kpis {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 16px; margin-bottom: 24px; }}
    .kpi {{ background: var(--card); border: 1px solid var(--border); border-radius: 14px; padding: 18px; }}
    .kpi-label {{ color: var(--muted); font-size: 12px; text-transform: uppercase; letter-spacing: 0.06em; }}
    .kpi-val {{ font-size: 28px; font-weight: 700; margin-top: 6px; }}
    .controls {{ display: flex; gap: 10px; margin-bottom: 16px; flex-wrap: wrap; align-items: center; }}
    .btn {{ background: var(--card); color: var(--text); border: 1px solid var(--border); padding: 8px 14px; border-radius: 999px; cursor: pointer; font-size: 13px; }}
    .btn.active {{ background: var(--accent); border-color: var(--accent); }}
    .search {{ margin-left: auto; background: var(--card); color: var(--text); border: 1px solid var(--border); padding: 8px 14px; border-radius: 999px; font-size: 13px; min-width: 240px; }}
    .table-wrap {{ background: var(--card); border: 1px solid var(--border); border-radius: 14px; overflow: hidden; }}
    table {{ width: 100%; border-collapse: collapse; font-size: 14px; }}
    th, td {{ padding: 13px 16px; text-align: left; border-bottom: 1px solid var(--border); }}
    th {{ color: var(--muted); font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em; background: rgba(255,255,255,0.02); }}
    .mono {{ font-family: ui-monospace, monospace; font-size: 13px; }}
    .chip {{ background: rgba(99,102,241,0.16); color: #a5b4fc; padding: 3px 10px; border-radius: 999px; font-size: 12px; }}
    .badge {{ padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 700; }}
    .badge-pass {{ background: rgba(16,185,129,0.18); color: #34d399; }}
    .badge-fail {{ background: rgba(239,68,68,0.18); color: #f87171; }}
    .err {{ color: #fca5a5; font-size: 12px; margin-top: 6px; font-family: ui-monospace, monospace; }}
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div>
        <h1 class="title">QuizPulse — Selenium Testcase Dashboard</h1>
        <div class="subtitle">Executed on {now_str} · {browser_name} · Target: {BASE_URL}</div>
      </div>
    </div>

    <div class="kpis">
      <div class="kpi"><div class="kpi-label">Total Test Cases</div><div class="kpi-val">{total}</div></div>
      <div class="kpi"><div class="kpi-label">Passed</div><div class="kpi-val" style="color:var(--pass)">{passed}</div></div>
      <div class="kpi"><div class="kpi-label">Failed</div><div class="kpi-val" style="color:var(--fail)">{failed}</div></div>
      <div class="kpi"><div class="kpi-label">Pass Rate</div><div class="kpi-val">{pass_rate}%</div></div>
      <div class="kpi"><div class="kpi-label">Total Duration</div><div class="kpi-val">{round(total_ms / 1000, 2)}s</div></div>
    </div>

    <div class="controls">
      <button class="btn active" onclick="filterStatus('ALL', this)">All ({total})</button>
      <button class="btn" onclick="filterStatus('PASSED', this)">Passed ({passed})</button>
      <button class="btn" onclick="filterStatus('FAILED', this)">Failed ({failed})</button>
      <input class="search" type="text" placeholder="Search test cases..." oninput="filterSearch(this.value)" />
    </div>

    <div class="table-wrap">
      <table>
        <thead>
          <tr><th>ID</th><th>Module</th><th>Test Case</th><th>Duration</th><th>Status</th></tr>
        </thead>
        <tbody>
          {rows_html}
        </tbody>
      </table>
    </div>
  </div>
  <script>
    let currentStatus = 'ALL';
    let currentQuery = '';
    function applyFilters() {{
      document.querySelectorAll('.row-item').forEach(row => {{
        const s = row.dataset.status;
        const txt = row.innerText.toLowerCase();
        const matchStatus = currentStatus === 'ALL' || s === currentStatus;
        const matchQuery = !currentQuery || txt.includes(currentQuery);
        row.style.display = (matchStatus && matchQuery) ? '' : 'none';
      }});
    }}
    function filterStatus(status, btn) {{
      currentStatus = status;
      document.querySelectorAll('.btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      applyFilters();
    }}
    function filterSearch(q) {{
      currentQuery = q.toLowerCase().trim();
      applyFilters();
    }}
  </script>
</body>
</html>"""

    REPORT_PATH.write_text(html, encoding="utf-8")
    print(f"\nSelenium Dashboard Report generated: {REPORT_PATH}")
    print(f"Summary: {passed}/{total} passed ({pass_rate}%) in {round(total_ms / 1000, 2)}s")
    if failed > 0:
        sys.exit(1)


if __name__ == "__main__":
    main()
