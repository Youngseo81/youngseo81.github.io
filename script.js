// DOM 요소 선택
const expressionInput = document.getElementById('expression');
const variableSelect = document.getElementById('variable');
const calculateBtn = document.getElementById('calculate-btn');
const errorMessage = document.getElementById('error-message');

// 결과 표시 요소들
const inputResult = document.getElementById('input-result');
const functionResult = document.getElementById('function-result');
const derivativeResult = document.getElementById('derivative-result');
const derivativeNotation = document.getElementById('derivative-notation');
const integralResult = document.getElementById('integral-result');
const integralNotation = document.getElementById('integral-notation');
const secondDerivativeResult = document.getElementById('second-derivative-result');

// 이벤트 리스너
calculateBtn.addEventListener('click', calculateResults);
expressionInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') calculateResults();
});

/**
 * Math.js 형식을 LaTeX 형식으로 변환
 * 예: "2*x" → "2x", "x^2" → "x^{2}", "sin(x)" → "\sin(x)"
 * 
 * @param {string} mathExpr - Math.js 형식의 식
 * @returns {string} LaTeX 형식의 식
 */
function mathToLatex(mathExpr) {
    if (!mathExpr) return '';
    
    let latex = mathExpr;
    
    // 1. 함수 이름 변환
    const functionMap = {
        'sin': '\\sin',
        'cos': '\\cos',
        'tan': '\\tan',
        'asin': '\\arcsin',
        'acos': '\\arccos',
        'atan': '\\arctan',
        'sinh': '\\sinh',
        'cosh': '\\cosh',
        'tanh': '\\tanh',
        'sqrt': '\\sqrt',
        'log': '\\log',
        'ln': '\\ln',
        'exp': 'e^',
        'abs': '|',
    };
    
    for (const [func, latexFunc] of Object.entries(functionMap)) {
        const regex = new RegExp(`\\b${func}\\(`, 'g');
        latex = latex.replace(regex, `${latexFunc}(`);
    }
    
    // 2. 거듭제곱 형식 변환 (x^2 → x^{2})
    latex = latex.replace(/\^(\d+)/g, '^{$1}');
    latex = latex.replace(/\^(\{[^}]+\})/g, '^{$1}'); // 이미 중괄호인 경우
    
    // 3. 나눗셈 형식 변환 (a/b → \frac{a}{b})
    // 단순한 나눗셈만 처리 (복잡한 식은 여기서는 제외)
    latex = latex.replace(/(\d+)\/(\d+)/g, '\\frac{$1}{$2}');
    
    // 4. 불필요한 * 제거 또는 \cdot로 변환
    // 숫자 뒤의 변수: 2x → 2x (그대로)
    // 변수 뒤의 변수: xy → x y (공백 추가)
    latex = latex.replace(/(\d)\*([a-z])/g, '$1$2'); // 2*x → 2x
    latex = latex.replace(/([a-z])\*([a-z])/g, '$1 $2'); // x*y → x y
    
    // 5. 상수 e 처리 (exp 이외)
    latex = latex.replace(/\be\^/g, 'e^'); // e^x 보존
    
    // 6. ln, log 처리
    latex = latex.replace(/ln\(/g, '\\ln(');
    latex = latex.replace(/log\(/g, '\\log(');
    
    // 7. 파이 기호
    latex = latex.replace(/\bpi\b/g, '\\pi');
    latex = latex.replace(/\be\b(?!\^)/g, 'e'); // e 상수 (거듭제곱이 아닌 경우)
    
    return latex;
}

/**
 * KaTeX로 라텍스 식을 렌더링
 * 렌더링 실패 시 원본 텍스트 표시
 * 
 * @param {HTMLElement} element - 렌더링할 요소
 * @param {string} latex - LaTeX 형식의 식
 */
function renderKaTeX(element, latex) {
    try {
        if (!latex || latex.trim() === '') {
            element.textContent = '식이 없습니다';
            return;
        }
        
        // KaTeX가 로드되었는지 확인
        if (typeof katex === 'undefined') {
            element.textContent = latex;
            console.warn('KaTeX not loaded yet');
            return;
        }
        
        // KaTeX로 렌더링
        katex.render(latex, element, {
            throwOnError: false,  // 오류 시에도 표시
            displayMode: true,    // 블록 모드 (중앙 정렬, 더 큰 폰트)
        });
    } catch (error) {
        console.error('KaTeX 렌더링 오류:', error);
        element.textContent = latex;  // 폴백: 원본 텍스트 표시
    }
}

/**
 * KaTeX로 인라인 식을 렌더링 (작은 크기)
 * 
 * @param {HTMLElement} element - 렌더링할 요소
 * @param {string} latex - LaTeX 형식의 식
 */
function renderKaTeXInline(element, latex) {
    try {
        if (!latex || latex.trim() === '') {
            element.textContent = '';
            return;
        }
        
        if (typeof katex === 'undefined') {
            element.textContent = latex;
            return;
        }
        
        katex.render(latex, element, {
            throwOnError: false,
            displayMode: false,  // 인라인 모드 (작은 폰트)
        });
    } catch (error) {
        console.error('KaTeX 인라인 렌더링 오류:', error);
        element.textContent = latex;
    }
}

/**
 * 메인 계산 함수
 * 사용자가 입력한 수학식에 대해 미분, 적분, 2차 미분을 계산하여 화면에 출력
 * KaTeX로 렌더링하여 수학 기호를 예쁘게 표시
 * 
 * 사용 예시:
 * - 입력: "x^2 + 2x"
 * - 1차 미분: "2*x + 2"
 * - 부정적분: "x^3/3 + x^2 + C"
 * - 2차 미분: "2"
 */
function calculateResults() {
    try {
        // 1. 입력 값 가져오기
        const expression = expressionInput.value.trim();
        const variable = variableSelect.value;

        // 2. 입력 검증
        if (!expression) {
            showError('수학식을 입력해주세요. (예: x^2 + 2x)');
            return;
        }

        // 3. 오류 메시지 숨기기
        clearError();

        // 4. 입력한 식 표시 (KaTeX로 렌더링)
        const inputLatex = mathToLatex(expression);
        renderKaTeX(inputResult, inputLatex);

        // 5. 원함수 검증 및 표시
        try {
            const compiledExpr = math.compile(expression);
            // 검증: 입력한 식이 유효한지 확인
            compiledExpr.evaluate({[variable]: 1});
            renderKaTeX(functionResult, inputLatex);
        } catch (e) {
            functionResult.textContent = '❌ 유효하지 않은 식입니다.';
            showError('입력한 식이 올바르지 않습니다: ' + e.message);
            return;
        }

        // 6. 계산 수행
        console.log(`📊 계산 시작: ${expression}, 변수: ${variable}`);
        
        const derivative = calculateDerivative(expression, variable);
        const integral = calculateIntegral(expression, variable);
        const secondDerivative = calculateSecondDerivative(expression, variable);

        // 7. 완료 메시지
        console.log('✅ 계산 완료!');

    } catch (error) {
        showError('계산 중 예상치 못한 오류가 발생했습니다: ' + error.message);
        console.error('❌ 오류 상세:', error);
    }
}

/**
 * 1차 미분 계산
 * Math.js의 math.derivative() 함수를 사용하여 자동으로 미분 계산
 * KaTeX로 렌더링하여 화면에 표시
 * 
 * @param {string} expression - 미분할 수학식
 * @param {string} variable - 미분 변수 (x, y, t 등)
 */
function calculateDerivative(expression, variable) {
    try {
        // 1. Math.js 파서로 식을 파싱
        const parsed = math.parse(expression);
        
        // 2. math.derivative() 함수로 미분 계산
        const derivative = math.derivative(parsed, variable);
        
        // 3. 결과 정리
        // math.simplify() 전역 함수 사용 (메서드 대신)
        let result;
        try {
            const simplified = math.simplify(derivative);
            result = simplified.toString();
        } catch (e) {
            // 단순화 실패 시 원본 사용
            result = derivative.toString();
        }

        // 4. LaTeX로 변환
        const latex = mathToLatex(result);
        
        // 5. KaTeX로 렌더링
        renderKaTeX(derivativeResult, latex);
        
        // 6. 수식 표기법 (d/dx 형식)
        const expressionLatex = mathToLatex(expression);
        const notationLatex = `\\frac{d}{d${variable}}\\left(${expressionLatex}\\right) = ${latex}`;
        renderKaTeXInline(derivativeNotation, notationLatex);
        
        return result;
    } catch (error) {
        derivativeResult.textContent = '❌ 미분 계산 실패: ' + error.message;
        derivativeNotation.textContent = '';
        showError('미분 계산 중 오류: ' + error.message);
        console.error('미분 오류 상세:', error);
        return null;
    }
}

/**
 * 2차 미분 계산
 * 1차 미분의 결과를 다시 미분하여 2차 미분 계산
 * KaTeX로 렌더링하여 화면에 표시
 * 
 * @param {string} expression - 원본 수학식
 * @param {string} variable - 미분 변수
 */
function calculateSecondDerivative(expression, variable) {
    try {
        const parsed = math.parse(expression);
        
        // 1차 미분
        const firstDerivative = math.derivative(parsed, variable);
        
        // 2차 미분 (1차 미분의 미분)
        const secondDerivative = math.derivative(firstDerivative, variable);
        
        // 결과 정리
        let result;
        try {
            const simplified = math.simplify(secondDerivative);
            result = simplified.toString();
        } catch (e) {
            // 단순화 실패 시 원본 사용
            result = secondDerivative.toString();
        }

        // LaTeX로 변환 및 렌더링
        const latex = mathToLatex(result);
        renderKaTeX(secondDerivativeResult, latex);
        
        return result;
    } catch (error) {
        secondDerivativeResult.textContent = '❌ 2차 미분 계산 실패: ' + error.message;
        console.error('2차 미분 오류 상세:', error);
        return null;
    }
}

/**
 * 적분 계산 (부정적분)
 * Math.js는 기호적 적분을 직접 지원하지 않으므로,
 * 고급 패턴 인식으로 일반적인 함수의 적분 공식을 적용합니다.
 * KaTeX로 렌더링하여 화면에 표시
 * 
 * @param {string} expression - 적분할 수학식
 * @param {string} variable - 적분 변수
 */
function calculateIntegral(expression, variable) {
    try {
        // 1. 기본 패턴 매칭으로 적분 시도
        const simpleResult = getBasicIntegral(expression, variable);
        
        if (simpleResult) {
            const latex = mathToLatex(simpleResult);
            renderKaTeX(integralResult, latex);
            
            // 수식 표기법
            const expressionLatex = mathToLatex(expression);
            const notationLatex = `\\int ${expressionLatex} \\, d${variable} = ${latex}`;
            renderKaTeXInline(integralNotation, notationLatex);
            
            return simpleResult;
        }

        // 2. 복합 식 처리
        const complexResult = getComplexIntegral(expression, variable);
        const latex = mathToLatex(complexResult);
        renderKaTeX(integralResult, latex);
        
        // 수식 표기법
        const expressionLatex = mathToLatex(expression);
        const notationLatex = `\\int ${expressionLatex} \\, d${variable} = ${latex}`;
        renderKaTeXInline(integralNotation, notationLatex);
        
        return complexResult;
    } catch (error) {
        integralResult.textContent = '❌ 적분 계산 실패';
        integralNotation.textContent = '';
        showError('적분 계산 중 오류: ' + error.message);
        return null;
    }
}

/**
 * 기본 적분 공식 (단순 함수)
 * 가장 일반적인 함수들의 적분을 계산합니다.
 * 
 * @param {string} expression - 적분할 수학식
 * @param {string} variable - 적분 변수
 * @returns {string|null} 적분 결과 또는 null
 */
function getBasicIntegral(expression, variable) {
    // 공백 제거
    const expr = expression.trim();
    
    // 1. 상수: c -> c*x + C
    if (/^-?\d+\.?\d*$/.test(expr)) {
        const c = parseFloat(expr);
        return `${c}*${variable} + C`;
    }
    
    // 2. 선형: x -> x²/2 + C
    if (expr === variable) {
        return `${variable}²/2 + C`;
    }
    
    // 3. 거듭제곱: x^n -> x^(n+1)/(n+1) + C
    const powerMatch = expr.match(new RegExp(`^${variable}\\^(-?\\d+)$`));
    if (powerMatch) {
        const n = parseInt(powerMatch[1]);
        if (n === -1) {
            return `ln(${variable}) + C`;  // 특수케이스: 1/x
        }
        const newPower = n + 1;
        return `${variable}^${newPower}/${newPower} + C`;
    }
    
    // 4. 상수배: c*x^n -> c*x^(n+1)/(n+1) + C
    const constPowerMatch = expr.match(new RegExp(`^(-?\\d+(\\.\\d+)?)\\*${variable}\\^(-?\\d+)$`));
    if (constPowerMatch) {
        const c = parseFloat(constPowerMatch[1]);
        const n = parseInt(constPowerMatch[3]);
        if (n === -1) {
            return `${c}*ln(${variable}) + C`;
        }
        const newPower = n + 1;
        return `${c}*${variable}^${newPower}/${newPower} + C`;
    }
    
    // 5. sin(x) -> -cos(x) + C
    if (expr === `sin(${variable})`) {
        return `-cos(${variable}) + C`;
    }
    
    // 6. cos(x) -> sin(x) + C
    if (expr === `cos(${variable})`) {
        return `sin(${variable}) + C`;
    }
    
    // 7. e^x (exp(x)) -> e^x + C
    if (expr === `exp(${variable})` || expr === `e^${variable}`) {
        return `exp(${variable}) + C`;
    }
    
    // 8. 1/x -> ln(x) + C
    if (expr === `1/${variable}`) {
        return `ln(${variable}) + C`;
    }
    
    // 9. tan(x) -> -ln(cos(x)) + C (또는 ln(sec(x)) + C)
    if (expr === `tan(${variable})`) {
        return `-ln(cos(${variable})) + C`;
    }
    
    return null;  // 패턴에 매치되지 않음
}

/**
 * 복합 적분 (여러 항의 합)
 * 선형성: ∫(f(x) + g(x))dx = ∫f(x)dx + ∫g(x)dx
 * 
 * @param {string} expression - 적분할 수학식
 * @param {string} variable - 적분 변수
 * @returns {string} 적분 결과
 */
function getComplexIntegral(expression, variable) {
    try {
        // 1. 식을 항으로 분리 (+ 또는 - 기준)
        const terms = splitByAdditionSubtraction(expression);
        
        if (terms.length > 1) {
            // 각 항의 적분을 계산하고 조합
            const integrals = terms.map(term => {
                const basic = getBasicIntegral(term.expr, variable);
                if (basic) {
                    // C를 제거하고 부호 적용
                    const withoutC = basic.replace(' + C', '');
                    if (term.positive) {
                        return withoutC;
                    } else {
                        return `-(${withoutC})`;
                    }
                }
                return `∫(${term.expr})d${variable}`;  // 계산 실패
            });
            
            return integrals.join(' + ').replace(/\+ -/g, '- ') + ' + C';
        }
        
        // 2. 단순히 "기호적 적분 미지원" 메시지
        return `[기호적 적분 미지원] ∫ ${expression} d${variable} + C`;
        
    } catch (error) {
        return `[오류] ∫ ${expression} d${variable} + C`;
    }
}

/**
 * 덧셈과 뺄셈으로 식을 항으로 분리
 * 예: "x^2 + 2x - 3" -> [
 *   {expr: "x^2", positive: true},
 *   {expr: "2x", positive: true},
 *   {expr: "3", positive: false}
 * ]
 * 
 * @param {string} expression - 분리할 식
 * @returns {Array} 항들의 배열
 */
function splitByAdditionSubtraction(expression) {
    const expr = expression.replace(/\s+/g, '');  // 공백 제거
    const terms = [];
    let currentTerm = '';
    let isPositive = true;
    let parenDepth = 0;
    
    for (let i = 0; i < expr.length; i++) {
        const char = expr[i];
        
        if (char === '(') parenDepth++;
        else if (char === ')') parenDepth--;
        else if ((char === '+' || char === '-') && parenDepth === 0) {
            if (currentTerm) {
                terms.push({expr: currentTerm, positive: isPositive});
            }
            currentTerm = '';
            isPositive = char === '+';
            continue;
        }
        
        currentTerm += char;
    }
    
    if (currentTerm) {
        terms.push({expr: currentTerm, positive: isPositive});
    }
    
    return terms.length > 0 ? terms : [{expr: expression, positive: true}];
}

/**
 * 오류 메시지 표시
 */
function showError(message) {
    errorMessage.textContent = `❌ ${message}`;
    errorMessage.classList.add('show');
}

/**
 * 오류 메시지 숨기기
 */
function clearError() {
    errorMessage.classList.remove('show');
    errorMessage.textContent = '';
}

// 초기 포커스
expressionInput.focus();
