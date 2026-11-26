const initials = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ']
const vowels = [...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ']
const finals = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ']
const compounds: Record<string, string> = { 'ㄳ': 'ㄱㅅ', 'ㄵ': 'ㄴㅈ', 'ㄶ': 'ㄴㅎ', 'ㄺ': 'ㄹㄱ', 'ㄻ': 'ㄹㅁ', 'ㄼ': 'ㄹㅂ', 'ㄽ': 'ㄹㅅ', 'ㄾ': 'ㄹㅌ', 'ㄿ': 'ㄹㅍ', 'ㅀ': 'ㄹㅎ', 'ㅄ': 'ㅂㅅ', 'ㅘ': 'ㅗㅏ', 'ㅙ': 'ㅗㅐ', 'ㅚ': 'ㅗㅣ', 'ㅝ': 'ㅜㅓ', 'ㅞ': 'ㅜㅔ', 'ㅟ': 'ㅜㅣ', 'ㅢ': 'ㅡㅣ' }
export const koreanWords = [
  '꽃', '눈', '별', '달', '해', '숲', '봄', '꿈', '길', '집', '돌', '산', '강', '새', '귤', '감', '밤', '빛', '책', '손', '발', '흙', '풀', '비', '밥', '물', '벼',
  '가을', '구름', '그림', '나무', '나비', '노을', '눈꽃', '단풍', '달빛', '마음', '바다', '바람', '별빛', '봄날', '사과', '산책', '숲속', '연필', '오늘', '우주', '웃음', '잔디', '종이', '초록', '하늘', '햇살', '행복',
  '가방', '가위', '가족', '강물', '거울', '겨울', '고래', '고양이', '구두', '국수', '그늘', '기차', '기쁨', '낙엽', '낮잠', '노래', '노트', '눈물', '다리', '단추', '당근', '대문', '도시', '동네', '동화', '들판', '등대', '딸기', '땅콩', '라면', '마당', '마을', '모자', '모래', '목소리', '문어', '물결', '바위', '박수', '반달', '발자국', '방울', '버섯', '버스', '벌판', '벚꽃', '보리', '보물', '봉투', '분필', '비누', '비행기', '빗방울', '사슴', '사진', '상자', '새벽', '샘물', '선물', '설탕', '소금', '소리', '소풍', '손님', '수박', '수첩', '시계', '시소', '신발', '안경', '안개', '아침', '약속', '양말', '여름', '여우', '연못', '열매', '영화', '오리', '우산', '우유', '운동', '음악', '의자', '이름', '이슬', '인사', '자두', '자전거', '장미', '저녁', '정원', '조개', '주머니', '지도', '지붕', '지우개', '진주', '참새', '창문', '책상', '친구', '코끼리', '토끼', '파도', '파랑', '편지', '포도', '풍선', '학교', '호수', '화분', '휴일',
  '무지개', '소나기', '동그라미', '강아지', '개나리', '개구리', '거북이', '고구마', '고드름', '골목길', '그네', '기차역', '나팔꽃', '놀이터', '눈사람', '단풍잎', '도토리', '돌고래', '동백꽃', '라일락', '민들레', '물고기', '물방울', '바닷가', '반딧불', '방울꽃', '별똥별', '병아리', '보라색', '보름달', '보자기', '분수대', '사과나무', '산딸기', '샌드위치', '선인장', '소나무', '솜사탕', '수수께끼', '수요일', '아지랑이', '안개꽃', '연두색', '오솔길', '옥수수', '온도계', '운동장', '유리창', '유채꽃', '자동차', '장난감', '장미꽃', '작은새', '종달새', '진달래', '초승달', '초콜릿', '칠판', '튤립', '토마토', '토요일', '파란색', '풀벌레', '해바라기', '해질녘', '해돋이', '해변', '호랑이', '호박꽃', '화요일', '휴지통',
  '고슴도치', '놀이공원', '도서관', '목요일', '미끄럼틀', '바이올린', '반짝임', '불가사리', '소꿉놀이', '수평선', '아이스크림', '어린이날', '우체통', '월요일', '종이접기', '종이비행기', '작은도서관', '작은아버지', '전자레인지', '여름방학', '겨울방학', '크리스마스', '꽃다발', '나뭇가지', '징검다리'
]
export function inputTokens(text: string): string[] {
  const units: string[] = []
  for (const character of text.normalize('NFC').toLowerCase()) {
    const code = character.codePointAt(0)!
    if (code >= 0xac00 && code <= 0xd7a3) {
      const syllable = code - 0xac00
      units.push(initials[Math.floor(syllable / 588)]!, vowels[Math.floor(syllable % 588 / 28)]!, finals[syllable % 28]!)
    } else if (code >= 0x1100 && code <= 0x1112) units.push(initials[code - 0x1100]!)
    else if (code >= 0x1161 && code <= 0x1175) units.push(vowels[code - 0x1161]!)
    else if (code >= 0x11a8 && code <= 0x11c2) units.push(finals[code - 0x11a7]!)
    else units.push(character)
  }
  return units.flatMap(unit => [...(compounds[unit] ?? unit)])
}
export function analyzeWordInput(word: string, input: string) {
  const target = inputTokens(word), entered = inputTokens(input)
  let matched = 0
  while (matched < entered.length && entered[matched] === target[matched]) matched++
  return { matched, valid: matched === entered.length, complete: input.normalize('NFC').toLowerCase() === word.normalize('NFC').toLowerCase() }
}
export function createKoreanWordDeck(random = Math.random) {
  const words = [...new Set(koreanWords)].filter(word => /^[가-힣]{1,5}$/.test(word))
  for (let i = words.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(Math.max(0, random()) * (i + 1)))
    ;[words[i], words[j]] = [words[j]!, words[i]!]
  }
  let index = 0
  return { next: (): string | null => words[index++] ?? null, get remaining() { return Math.max(0, words.length - index) } }
}
