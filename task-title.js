// PLATO labels may include the instructor after the section, e.g. 컴퓨터구조 (059) 백윤주.
function findCourseSection(label) { return /\s*(?:[(（]\s*(?:\d{1,3}(?:\s*분반)?|분반\s*\d{1,3})\s*[)）]|\s+\d{1,3}\s*분반)/u.exec(label); }
function stripPlatoCourseLabels(value) {
  const label = (value || '').replace(/\s+/gu,' ').trim();
  // The previous parser could leave "과정 학부" in previously synchronized data.
  const prefix = /^(?:(?:\[?(?:\d{4}\s*년(?:도)?\s*|\d{4}[-~_])\d{1,2}\s*학기\]?|\[(?:교과|학부|전공|교양)\])\s*[-–:]?\s*|(?:교과\s*과정|과정)\s+(?:학부|대학원)\s+|교과\s*[-–:]\s*)+/u;
  return label.replace(prefix,'').trim();
}
function calendarCourseName(value) {
  const label = stripPlatoCourseLabels(value);
  const section = findCourseSection(label);
  return section && section.index > 0 ? label.slice(0, section.index).trimEnd() : label;
}
function calendarTaskTitle(task, source = task.source) {
  const rawCourse = (task.courseName || ({NESPA:'자료구조', Moodle:'AI프로그래밍'})[source] || '').trim();
  const course = calendarCourseName(rawCourse);
  let name = (task.title || '').trim();
  if (course && name.startsWith(course)) {
    const suffix = name.slice(course.length);
    const prefixSeparator = /^\s*-\s*/u.exec(suffix);
    if (prefixSeparator) name = suffix.slice(prefixSeparator[0].length);
    const section = findCourseSection(suffix);
    if (section?.index === 0) {
      const afterSection = suffix.slice(section[0].length);
      const separator = /^\s*(?:[가-힣]{2,5}(?:\s*교수(?:님)?)?\s*)?[-–—]\s*/u.exec(afterSection);
      if (separator) name = afterSection.slice(separator[0].length);
    }
  }
  if (source === 'NESPA') name = name.replace(/^Nespa-(?=\d+\.)/i,'');
  return course && name ? course+' - '+name : name || course;
}
function calendarTitleHtml(task) {
  return calendarTaskTitle(task).replace(/[&<>"']/g, ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}
