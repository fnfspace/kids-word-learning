"use strict";

const sets = {
  "1": "master_week-1-12_v1.txt",
  "2": "master_week-1-8_v2.txt",
  "3": "master_week-1-6_v3.txt"
};
const stages = [
  { title: "단어 카드", description: "그림과 단어를 함께 보고 익혀요" },
  { title: "그림 찾기", description: "단어와 어울리는 그림을 골라보세요" },
  { title: "단어 읽기", description: "단어를 소리 내어 읽고 따라 해요" },
  { title: "한 글자씩 듣기", description: "글자를 하나씩 천천히 들어보세요" },
  { title: "글자 찾기", description: "그림을 보고 글자를 차례대로 골라요" }
];
const $ = id => document.getElementById(id);
const home = $("home");
const stage = $("stage");
const content = $("stage-content");
const feedback = $("feedback");
const versionSelect = $("version");
const weekSelect = $("week");
const status = $("load-status");
const stageButtons = [...document.querySelectorAll("[data-stage]")];
let weeks = [];
let words = [];
let currentIndex = 0;
let currentStage = 1;
let renderId = 0;
let loadId = 0;
let demoId = 0;
let demoRunning = false;
let solved = false;

function shuffle(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function displayWord(word) {
  return word.replace(/\(.*?\)/g, "").trim();
}

function setStatus(message, isError = false) {
  status.textContent = message;
  status.classList.toggle("error", isError);
}

function setEnabled(enabled) {
  stageButtons.forEach(button => { button.disabled = !enabled; });
  $("shuffle").disabled = !enabled;
  $("demo").disabled = !enabled && !demoRunning;
}

function updateUrl() {
  const url = new URL(location.href);
  url.searchParams.set("v", versionSelect.value);
  url.searchParams.set("week", `Week${String(weekSelect.value).padStart(2, "0")}`);
  history.replaceState(null, "", url);
  document.title = `말랑말랑 단어 놀이터 - ${weekSelect.value}주차`;
}

function selectWeek() {
  words = shuffle(weeks[Number(weekSelect.value) - 1] || []);
  currentIndex = 0;
  setEnabled(words.length > 0);
  if (!words.length) {
    setStatus("이 주차에 학습할 단어가 없어요. 다른 주차를 골라주세요.", true);
    return;
  }
  updateUrl();
  setStatus(`${weekSelect.value}주차 · 단어 ${words.length}개가 준비됐어요!`);
  $("hero-image").src = imagePath(words[0]);
}

async function loadSet(version, requestedWeek = 1) {
  const requestId = ++loadId;
  setEnabled(false);
  weekSelect.disabled = true;
  setStatus("단어를 불러오는 중이에요.");
  try {
    const response = await fetch(sets[version]);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const text = await response.text();
    if (requestId !== loadId) return;
    weeks = text.replace(/^\uFEFF/, "").trim().split(/\r?\n/).map(line =>
      line.split(",").map(word => word.trim()).filter(Boolean)
    );
    if (!weeks.some(week => week.length)) throw new Error("단어 목록이 비어 있습니다.");
    weekSelect.replaceChildren();
    weeks.forEach((week, index) => {
      const option = document.createElement("option");
      option.value = String(index + 1);
      option.textContent = `${index + 1}주차`;
      option.disabled = week.length === 0;
      weekSelect.appendChild(option);
    });
    const chosen = Number.isInteger(requestedWeek) && weeks[requestedWeek - 1]?.length
      ? requestedWeek : weeks.findIndex(week => week.length) + 1;
    weekSelect.value = String(chosen);
    weekSelect.disabled = false;
    selectWeek();
  } catch (error) {
    if (requestId !== loadId) return;
    console.error("단어 목록을 불러오지 못했습니다.", error);
    weeks = [];
    words = [];
    setEnabled(false);
    setStatus("단어를 불러오지 못했어요. 로컬 웹 서버로 실행했는지 확인하고 새로고침해 주세요.", true);
  }
}

function imagePath(word) {
  const extension = versionSelect.value === "1" && word === "에어컨" ? "svg" : "png";
  return `img_v${versionSelect.value}/${encodeURIComponent(word)}.${extension}`;
}

function makeImage(word, className = "") {
  const image = document.createElement("img");
  image.src = imagePath(word);
  image.alt = displayWord(word);
  image.className = className;
  image.addEventListener("error", () => {
    image.alt = `${displayWord(word)} 그림을 불러오지 못했어요`;
    console.error("그림을 불러오지 못했습니다:", image.src);
    showFeedback("그림을 불러오지 못했어요. 이미지 파일을 확인해 주세요.", true);
  });
  return image;
}

function speak(text) {
  if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) {
    showFeedback("이 브라우저에서는 소리 듣기를 지원하지 않아요.", true);
    return;
  }
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "ko-KR";
  utterance.rate = 0.9;
  const voice = speechSynthesis.getVoices().find(item => item.lang.toLowerCase().startsWith("ko"));
  if (voice) utterance.voice = voice;
  utterance.onerror = event => {
    if (event.error !== "interrupted" && event.error !== "canceled") {
      console.error("음성을 재생하지 못했습니다:", event.error);
      showFeedback("소리를 재생하지 못했어요. 기기의 음성 설정을 확인해 주세요.", true);
    }
  };
  speechSynthesis.cancel();
  speechSynthesis.speak(utterance);
}

function cancelSpeech() {
  if ("speechSynthesis" in window) speechSynthesis.cancel();
}

function showFeedback(message, isError = false) {
  feedback.textContent = message;
  feedback.classList.toggle("error", isError);
}

function later(callback, delay, id = renderId) {
  setTimeout(() => {
    if (id === renderId && !stage.hidden) callback();
  }, delay);
}

function showHome() {
  renderId++;
  cancelSpeech();
  stage.hidden = true;
  home.hidden = false;
  document.body.classList.remove("is-playing");
  window.scrollTo(0, 0);
}

function startStage(number) {
  if (!words.length) return;
  currentStage = number;
  currentIndex = 0;
  home.hidden = true;
  stage.hidden = false;
  stage.dataset.stage = String(number);
  document.body.classList.add("is-playing");
  $("stage-title").textContent = stages[number - 1].title;
  $("stage-description").textContent = stages[number - 1].description;
  $("stage-label").textContent = `PLAY 0${number}`;
  $("stage-week").textContent = `모음 ${versionSelect.value} · ${weekSelect.value}주차`;
  window.scrollTo(0, 0);
  render();
}

function move(offset) {
  const next = currentIndex + offset;
  if (next < 0 || next >= words.length) return;
  currentIndex = next;
  render();
}

function createWord(text, className = "large-word") {
  const element = document.createElement("div");
  element.className = className;
  element.textContent = text;
  return element;
}

function complete() {
  if (solved) return;
  solved = true;
  showFeedback(currentIndex === words.length - 1 ? "참 잘했어요! 마지막 단어까지 완성했어요 ✨" : "정답이에요! 참 잘했어요 ✨");
  if (currentIndex < words.length - 1) later(() => move(1), 1500);
}

function renderPictureQuiz(word) {
  content.append(createWord(displayWord(word)));
  const prompt = createWord("단어와 알맞은 그림을 골라주세요", "prompt");
  content.append(prompt);
  const choices = document.createElement("div");
  choices.className = "choice-grid";
  const alternatives = shuffle(words.filter(item => displayWord(item) !== displayWord(word)));
  const distinct = [];
  alternatives.forEach(item => {
    if (!distinct.some(other => displayWord(other) === displayWord(item))) distinct.push(item);
  });
  shuffle([word, ...distinct.slice(0, 2)]).forEach(choice => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "image-choice";
    button.setAttribute("aria-label", `${displayWord(choice)} 그림`);
    button.append(makeImage(choice));
    button.addEventListener("click", () => {
      if (solved) return;
      speak(displayWord(choice));
      if (choice === word) {
        button.classList.add("correct");
        complete();
      } else {
        button.classList.add("wrong");
        showFeedback("괜찮아요! 다시 한번 골라볼까요?", true);
      }
    });
    choices.append(button);
  });
  content.append(choices);
}

function renderLetters(word) {
  const letters = Array.from(displayWord(word));
  const display = document.createElement("div");
  display.className = "large-word";
  letters.forEach(letter => {
    const span = document.createElement("span");
    span.className = "letter-unit";
    span.textContent = letter;
    display.append(span);
  });
  content.append(display, createWord("소리를 듣고 함께 따라 해요", "prompt"));
  return () => {
    const id = ++renderId;
    const spans = [...display.children];
    spans.forEach(span => span.classList.remove("active"));
    if (letters.length > 1) {
      letters.forEach((letter, index) => later(() => {
        spans.forEach(span => span.classList.remove("active"));
        spans[index].classList.add("active");
        speak(letter);
      }, index * 1500, id));
    }
    later(() => {
      spans.forEach(span => span.classList.add("active"));
      speak(displayWord(word));
    }, letters.length > 1 ? letters.length * 1500 : 0, id);
  };
}

function renderSpelling(word) {
  const letters = Array.from(displayWord(word));
  const top = document.createElement("div");
  top.className = "word-display";
  top.append(makeImage(word, "word-image"));
  const slots = document.createElement("div");
  slots.className = "slots";
  const boxes = letters.map(() => {
    const box = document.createElement("span");
    box.className = "slot empty";
    slots.append(box);
    return box;
  });
  top.append(slots);
  content.append(top, createWord("글자를 순서대로 골라주세요", "prompt"));
  const options = document.createElement("div");
  options.className = "letters";
  const extras = [...new Set(words.flatMap(item => Array.from(displayWord(item))))]
    .filter(letter => !letters.includes(letter));
  let position = 0;
  shuffle([...letters, ...shuffle(extras).slice(0, Math.max(0, 6 - letters.length))]).forEach(letter => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "letter-choice";
    button.textContent = letter;
    button.addEventListener("click", () => {
      if (solved || button.disabled) return;
      speak(letter);
      if (letter === letters[position]) {
        boxes[position].textContent = letter;
        boxes[position].classList.remove("empty");
        button.classList.add("correct");
        button.disabled = true;
        position++;
        if (position === letters.length) complete();
        else showFeedback("좋아요! 다음 글자도 찾아볼까요?");
      } else {
        button.classList.add("wrong");
        showFeedback("괜찮아요! 다른 글자를 골라볼까요?", true);
        later(() => button.classList.remove("wrong"), 700);
      }
    });
    options.append(button);
  });
  content.append(options);
}

function render() {
  renderId++;
  cancelSpeech();
  solved = false;
  content.replaceChildren();
  showFeedback("");
  const word = words[currentIndex];
  const label = displayWord(word);
  $("progress-text").textContent = `${currentIndex + 1} / ${words.length}`;
  const percent = Math.round(((currentIndex + 1) / words.length) * 100);
  $("progress-fill").style.width = `${percent}%`;
  document.querySelector(".progress-track").setAttribute("aria-valuenow", String(percent));
  $("previous").disabled = currentIndex === 0;
  $("next").disabled = currentIndex === words.length - 1;
  $("speaker").onclick = () => speak(label);
  if (currentStage === 1) {
    const display = document.createElement("div");
    display.className = "word-display";
    display.append(makeImage(word, "word-image"), createWord(label));
    content.append(display, createWord("그림을 보고 단어를 읽어보세요", "prompt"));
    later(() => speak(label), 400);
  } else if (currentStage === 2) {
    renderPictureQuiz(word);
  } else if (currentStage === 3) {
    content.append(createWord(label), createWord("큰 소리로 읽어볼까요?", "prompt"));
  } else if (currentStage === 4) {
    const playLetters = renderLetters(word);
    $("speaker").onclick = playLetters;
    later(playLetters, 400);
  } else {
    renderSpelling(word);
    later(() => speak(label), 400);
  }
}

function stopDemo() {
  if (demoRunning) setStatus("자동 보기를 멈췄어요.");
  demoId++;
  demoRunning = false;
  $("demo").textContent = "▷ 자동으로 보기";
  setEnabled(words.length > 0);
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function runDemo() {
  if (demoRunning) {
    stopDemo();
    return;
  }
  if (!words.length) return;
  const id = ++demoId;
  demoRunning = true;
  $("demo").textContent = "■ 자동 보기 중지";
  setStatus("자동으로 다섯 가지 놀이를 보여드려요. 직접 조작하면 자동 보기가 멈춰요.");
  for (let number = 1; number <= stages.length; number++) {
    if (id !== demoId) return;
    startStage(number);
    for (let index = 0; index < words.length; index++) {
      if (id !== demoId) return;
      const word = words[index];
      await wait(number === 4 ? Math.max(2500, Array.from(displayWord(word)).length * 1500 + 1000) : 1800);
      if (id !== demoId) return;
      if (number === 2) {
        const answer = [...content.querySelectorAll(".image-choice")]
          .find(button => button.getAttribute("aria-label") === `${displayWord(word)} 그림`);
        if (answer) answer.click();
      } else if (number === 5) {
        for (const letter of Array.from(displayWord(word))) {
          if (id !== demoId) return;
          const button = [...content.querySelectorAll(".letter-choice")]
            .find(item => !item.disabled && item.textContent === letter);
          if (button) button.click();
          await wait(600);
        }
      } else if (index < words.length - 1) {
        move(1);
      }
      if ((number === 2 || number === 5) && index < words.length - 1) await wait(1600);
    }
    await wait(1600);
  }
  if (id === demoId) {
    stopDemo();
    showHome();
    setStatus("다섯 가지 놀이를 모두 살펴봤어요!");
  }
}

versionSelect.addEventListener("change", () => { stopDemo(); loadSet(versionSelect.value); });
weekSelect.addEventListener("change", () => { stopDemo(); selectWeek(); });
$("shuffle").addEventListener("click", () => {
  stopDemo();
  words = shuffle(words);
  setStatus("단어 순서를 섞었어요! 새로운 순서로 놀아볼까요?");
});
$("demo").addEventListener("click", runDemo);
stageButtons.forEach(button => button.addEventListener("click", () => {
  stopDemo();
  startStage(Number(button.dataset.stage));
}));
$("home-button").addEventListener("click", () => { stopDemo(); showHome(); });
$("previous").addEventListener("click", () => { stopDemo(); move(-1); });
$("next").addEventListener("click", () => { stopDemo(); move(1); });
content.addEventListener("pointerdown", () => { if (demoRunning) stopDemo(); });
$("speaker").addEventListener("pointerdown", () => { if (demoRunning) stopDemo(); });
document.addEventListener("keydown", event => {
  if (event.key === "F5") {
    event.preventDefault();
    runDemo();
  } else if (demoRunning && event.key !== "Tab") {
    stopDemo();
  }
});

const params = new URLSearchParams(location.search);
const requestedVersion = params.get("v");
versionSelect.value = Object.hasOwn(sets, requestedVersion) ? requestedVersion : "1";
const weekMatch = /^Week(\d+)$/i.exec(params.get("week") || "");
loadSet(versionSelect.value, weekMatch ? Number(weekMatch[1]) : 1);
