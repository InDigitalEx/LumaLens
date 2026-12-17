use crate::config::AppConfig;
use anyhow::Result;
use parking_lot::Mutex;
use reqwest::Client;
use serde_json::json;
use std::collections::{HashMap, VecDeque};
use std::sync::OnceLock;
use std::time::Duration;

static CACHE: OnceLock<Mutex<HashMap<String, String>>> = OnceLock::new();
static HISTORY: OnceLock<Mutex<VecDeque<(String, String)>>> = OnceLock::new();
static HTTP: OnceLock<Client> = OnceLock::new();

const MAX_CONTEXT_LINES: usize = 5;

fn cache() -> &'static Mutex<HashMap<String, String>> {
    CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn history() -> &'static Mutex<VecDeque<(String, String)>> {
    HISTORY.get_or_init(|| Mutex::new(VecDeque::with_capacity(MAX_CONTEXT_LINES)))
}

pub fn clear_cache() {
    cache().lock().clear();
    history().lock().clear();
}

fn record_history(source: &str, translated: &str) {
    let s = source.trim();
    let t = translated.trim();
    if s.is_empty() || t.is_empty() {
        return;
    }
    let mut h = history().lock();
    if let Some((last_s, _)) = h.back() {
        if last_s == s {
            return;
        }
    }
    if h.len() >= MAX_CONTEXT_LINES {
        h.pop_front();
    }
    h.push_back((s.to_string(), t.to_string()));
}

fn format_context_block() -> String {
    let h = history().lock();
    if h.is_empty() {
        return String::new();
    }
    let mut out = String::from("Recent dialogue context (for terminology, tone, and gender consistency — DO NOT re-translate or include these lines in your output):\n");
    for (src, tr) in h.iter() {
        out.push_str(&format!("- \"{}\" => \"{}\"\n", src, tr));
    }
    out.push('\n');
    out
}

fn http() -> &'static Client {
    HTTP.get_or_init(|| {
        Client::builder()
            .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
            .tcp_nodelay(true)
            .timeout(Duration::from_secs(8))
            .build()
            .unwrap_or_else(|_| Client::new())
    })
}

async fn parse_json_response(resp: reqwest::Response) -> Result<serde_json::Value> {
    let status = resp.status();
    let body_text = resp
        .text()
        .await
        .map_err(|e| anyhow::anyhow!("Network read error ({status}): {e}"))?;
    if !status.is_success() {
        let preview: String = body_text.chars().take(160).collect();
        anyhow::bail!("HTTP {}: {}", status.as_u16(), preview);
    }
    serde_json::from_str(&body_text).map_err(|e| {
        let preview: String = body_text.chars().take(140).collect();
        anyhow::anyhow!("Invalid JSON ({e}): {preview}")
    })
}

pub async fn translate_text(text: &str, cfg: &AppConfig) -> Result<String> {
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return Ok(String::new());
    }

    let cache_key = make_cache_key(trimmed, cfg);

    if let Some(hit) = cache().lock().get(&cache_key).cloned() {
        return Ok(hit);
    }

    let translated = match cfg.translator_engine.as_str() {
        "google_cloud" => translate_google_cloud(trimmed, cfg).await?,
        "gemini" => translate_gemini(trimmed, cfg).await?,
        "openai" => translate_openai(trimmed, cfg).await?,
        "openrouter" => translate_openrouter(trimmed, cfg).await?,
        "groq" => translate_groq(trimmed, cfg).await?,
        "deepl" => translate_deepl(trimmed, cfg).await?,
        "ollama" => translate_ollama(trimmed, cfg).await?,
        _ => translate_google_free(trimmed, cfg).await?,
    };

    if !translated.is_empty() {
        let mut guard = cache().lock();
        if guard.len() > 5000 {
            guard.clear();
        }
        guard.insert(cache_key, translated.clone());
        drop(guard);
        record_history(trimmed, &translated);
    }

    Ok(translated)
}

async fn translate_google_free(text: &str, cfg: &AppConfig) -> Result<String> {
    let sl = if cfg.source_lang.is_empty() {
        "auto"
    } else {
        &cfg.source_lang
    };
    let tl = if cfg.target_lang.is_empty() {
        "ru"
    } else {
        &cfg.target_lang
    };

    let url = format!(
        "https://translate.googleapis.com/translate_a/single?client=gtx&sl={}&tl={}&dt=t&q={}",
        urlencoding::encode(sl),
        urlencoding::encode(tl),
        urlencoding::encode(text)
    );

    // Primary endpoint with a strict 2.5s timeout before falling back
    let primary = tokio::time::timeout(
        Duration::from_millis(1800),
        http()
            .get(&url)
            .header("Accept", "application/json, text/plain, */*")
            .send(),
    )
    .await;

    if let Ok(Ok(resp)) = primary {
        if let Ok(Ok(json_val)) =
            tokio::time::timeout(Duration::from_millis(1800), parse_json_response(resp)).await
        {
            let mut out = String::new();
            if let Some(sentences) = json_val.get(0).and_then(|v| v.as_array()) {
                for s in sentences {
                    if let Some(part) = s.get(0).and_then(|v| v.as_str()) {
                        out.push_str(part);
                    }
                }
            }
            if !out.trim().is_empty() {
                return Ok(out.trim().to_string());
            }
        }
    }

    // Backup public endpoint if primary times out or returns 429/HTML
    let backup_url = format!(
        "https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl={}&tl={}&q={}",
        urlencoding::encode(sl),
        urlencoding::encode(tl),
        urlencoding::encode(text)
    );
    let resp = http()
        .get(&backup_url)
        .header("Accept", "application/json, text/plain, */*")
        .send()
        .await?;
    let json_val = parse_json_response(resp).await?;
    if let Some(arr) = json_val.as_array() {
        let mut out = String::new();
        for item in arr {
            if let Some(s) = item.as_str() {
                out.push_str(s);
            } else if let Some(s) = item.get(0).and_then(|v| v.as_str()) {
                out.push_str(s);
            }
        }
        return Ok(out.trim().to_string());
    }
    Ok(String::new())
}

async fn translate_google_cloud(text: &str, cfg: &AppConfig) -> Result<String> {
    let key = cfg.api_keys.google_cloud_key.trim();
    if key.is_empty() {
        return translate_google_free(text, cfg).await;
    }

    let url = format!(
        "https://translation.googleapis.com/language/translate/v2?key={}",
        urlencoding::encode(key)
    );

    let mut body = json!({
        "q": text,
        "target": cfg.target_lang,
        "format": "text"
    });
    if cfg.source_lang != "auto" && !cfg.source_lang.is_empty() {
        body["source"] = json!(cfg.source_lang);
    }

    let resp = parse_json_response(http().post(&url).json(&body).send().await?).await?;
    let translated = resp["data"]["translations"][0]["translatedText"]
        .as_str()
        .unwrap_or("")
        .to_string();

    Ok(translated)
}

fn build_llm_instructions(custom: &str, source_lang: &str, target_lang: &str) -> String {
    let ocr_rule = "OCR cleanup: Input comes from screen OCR and often glues adjacent UI icons/bullets/borders onto words as stray leading/trailing letters or symbols (e.g. \"APictures\" -> \"Pictures\", \"OHome\" -> \"Home\", \"lSettings\" -> \"Settings\", \"•Downloads\" -> \"Downloads\", \"0Music\" -> \"Music\") or introduces minor letter typos. Silently strip stray icon glyphs and fix obvious OCR typos before translating; skip pure icon/symbol garbage.";
    let length_rule = "Length constraint: Keep each translated string about the same character length as its source (no longer, or at most ~15-20% longer). Do not add filler words, exclamations, or explanations so text fits the original on-screen box.";
    let trimmed = custom.trim();
    if !trimmed.is_empty() {
        let mut rendered = trimmed
            .replace("{source}", source_lang)
            .replace("{target}", target_lang);
        let lower = trimmed.to_lowercase();
        if !lower.contains("{target}") && !lower.contains("translate") && !lower.contains("перевод") {
            rendered = format!(
                "Translate from '{source_lang}' to '{target_lang}'. Style: {rendered}\nOutput ONLY the final translated text."
            );
        } else if !lower.contains("{target}") && !lower.contains(&target_lang.to_lowercase()) {
            rendered.push_str(&format!(
                "\nTranslate from '{source_lang}' to '{target_lang}'. Output ONLY the final translated text."
            ));
        }
        if !lower.contains("apictures") && !lower.contains("icon") && !lower.contains("иконк") {
            rendered.push_str(&format!("\n{ocr_rule}"));
        }
        if !lower.contains("character length") && !lower.contains("количеству символов") && !lower.contains("длины") {
            rendered.push_str(&format!("\n{length_rule}"));
        }
        return rendered;
    }
    format!(
        "You are an expert video game and UI localization translator.\n\
         Translate the text from '{source_lang}' to '{target_lang}'.\n\
         Rules:\n\
         - Keep gaming terms, card keywords, HUD labels, button prompts (e.g. [E], [Shift]), and proper names accurate and consistent.\n\
         - {ocr_rule}\n\
         - {length_rule}\n\
         - Output ONLY the final translated text with no quotes, notes, or explanations."
    )
}

fn build_llm_prompt(text: &str, cfg: &AppConfig) -> String {
    let context = format_context_block();
    let rules = build_llm_instructions(&cfg.llm_prompt, &cfg.source_lang, &cfg.target_lang);
    format!("{rules}\n\n{context}Text to translate:\n{text}")
}

fn strip_code_fences(raw: &str) -> &str {
    let s = raw.trim();
    if let Some(after) = s.strip_prefix("```") {
        let after_lang = after
            .find('\n')
            .map(|idx| &after[idx + 1..])
            .unwrap_or(after);
        return after_lang.strip_suffix("```").unwrap_or(after_lang).trim();
    }
    s
}

fn make_cache_key(text: &str, cfg: &AppConfig) -> String {
    let model_tag = match cfg.translator_engine.as_str() {
        "gemini" => cfg.api_keys.gemini_model.as_str(),
        "openai" => cfg.api_keys.openai_model.as_str(),
        "openrouter" => cfg.api_keys.openrouter_model.as_str(),
        "groq" => cfg.api_keys.groq_model.as_str(),
        "ollama" => cfg.api_keys.ollama_model.as_str(),
        _ => "",
    };
    let prompt_tag = if matches!(
        cfg.translator_engine.as_str(),
        "gemini" | "openai" | "openrouter" | "groq" | "ollama"
    ) {
        cfg.llm_prompt.trim()
    } else {
        ""
    };
    format!(
        "{}|{}|{}|{}|{}|{}",
        cfg.translator_engine,
        model_tag,
        prompt_tag
            .bytes()
            .fold(0u64, |acc, b| acc.wrapping_mul(31).wrapping_add(b as u64)),
        cfg.source_lang,
        cfg.target_lang,
        text
    )
}

/// Translates multiple OCR blocks in a SINGLE LLM call (preventing HTTP 429 rate limits and
/// dropped blocks on Gemini/OpenAI/OpenRouter/Groq/Ollama). Returns `Vec<Result<String>>` aligned with `texts`.
pub async fn translate_batch(texts: &[String], cfg: &AppConfig) -> Vec<Result<String>> {
    let is_llm = matches!(
        cfg.translator_engine.as_str(),
        "gemini" | "openai" | "openrouter" | "groq" | "ollama"
    );
    if texts.is_empty() {
        return Vec::new();
    }
    if !is_llm || texts.len() == 1 {
        let mut out = Vec::with_capacity(texts.len());
        for t in texts {
            out.push(translate_text(t, cfg).await);
        }
        return out;
    }

    let mut out: Vec<Option<Result<String>>> = (0..texts.len()).map(|_| None).collect();
    let mut missing: Vec<(usize, String, String)> = Vec::new();
    {
        let c = cache().lock();
        for (i, t) in texts.iter().enumerate() {
            let trimmed = t.trim();
            if trimmed.is_empty() {
                out[i] = Some(Ok(String::new()));
                continue;
            }
            let key = make_cache_key(trimmed, cfg);
            if let Some(hit) = c.get(&key) {
                out[i] = Some(Ok(hit.clone()));
            } else {
                missing.push((i, trimmed.to_string(), key));
            }
        }
    }

    if !missing.is_empty() {
        let items: Vec<&str> = missing.iter().map(|(_, t, _)| t.as_str()).collect();
        let rules = build_llm_instructions(&cfg.llm_prompt, &cfg.source_lang, &cfg.target_lang);
        let input_json = serde_json::to_string(&items).unwrap_or_else(|_| "[]".to_string());
        let batch_instruction = format!(
            "{rules}\n\n\
             Translate EVERY string in the JSON array below from '{}' to '{}'.\n\
             CRITICAL:\n\
             - Return ONLY a valid JSON array of strings of the EXACT same length ({}).\n\
             - Keep the exact order; do NOT skip, merge, or drop any element.\n\
             - No markdown fences, no commentary.\n\n\
             Input JSON array:\n{input_json}",
            cfg.source_lang,
            cfg.target_lang,
            items.len()
        );

        let raw_res = match cfg.translator_engine.as_str() {
            "gemini" => call_gemini_raw(&batch_instruction, cfg, true).await,
            "openai" => call_openai_raw(&rules, &batch_instruction, cfg).await,
            "openrouter" => call_openrouter_raw(&rules, &batch_instruction, cfg).await,
            "groq" => call_groq_raw(&rules, &batch_instruction, cfg).await,
            "ollama" => call_ollama_raw(&batch_instruction, cfg).await,
            _ => Err(anyhow::anyhow!("Not an LLM engine")),
        };

        let parsed_ok = match raw_res {
            Ok(raw) => {
                let cleaned = strip_code_fences(&raw);
                match serde_json::from_str::<Vec<String>>(cleaned) {
                    Ok(arr) if arr.len() == missing.len() => {
                        let mut guard = cache().lock();
                        if guard.len() > 5000 {
                            guard.clear();
                        }
                        for ((orig_idx, _, key), tr) in missing.iter().zip(arr.into_iter()) {
                            let tr_clean = tr.trim().to_string();
                            if !tr_clean.is_empty() {
                                guard.insert(key.clone(), tr_clean.clone());
                            }
                            out[*orig_idx] = Some(Ok(tr_clean));
                        }
                        true
                    }
                    _ => false,
                }
            }
            Err(_) => false,
        };

        if !parsed_ok {
            // Fallback: translate missing items individually with low concurrency so we don't hit 429
            for (orig_idx, trimmed, _) in missing {
                let mut res = translate_text(&trimmed, cfg).await;
                if res.is_err() {
                    tokio::time::sleep(Duration::from_millis(250)).await;
                    res = translate_text(&trimmed, cfg).await;
                }
                out[orig_idx] = Some(res);
            }
        }
    }

    out.into_iter()
        .map(|o| o.unwrap_or_else(|| Ok(String::new())))
        .collect()
}

async fn call_gemini_raw(prompt: &str, cfg: &AppConfig, json_mode: bool) -> Result<String> {
    let key = cfg.api_keys.gemini_key.trim();
    if key.is_empty() {
        return Err(anyhow::anyhow!("Gemini API key is empty"));
    }
    let model = if cfg.api_keys.gemini_model.is_empty() {
        "gemini-3.5-flash-lite"
    } else {
        &cfg.api_keys.gemini_model
    };
    let url = format!(
        "https://generativelanguage.googleapis.com/v1beta/models/{}:generateContent?key={}",
        model,
        urlencoding::encode(key)
    );

    let gen_cfg = if json_mode {
        json!({ "temperature": 0.1, "responseMimeType": "application/json" })
    } else {
        json!({ "temperature": 0.1 })
    };
    let body = json!({
        "contents": [{ "parts": [{ "text": prompt }] }],
        "generationConfig": gen_cfg
    });

    let resp = parse_json_response(http().post(&url).json(&body).send().await?).await?;
    let out = resp["candidates"][0]["content"]["parts"][0]["text"]
        .as_str()
        .unwrap_or("")
        .trim()
        .to_string();
    Ok(out)
}

async fn translate_gemini(text: &str, cfg: &AppConfig) -> Result<String> {
    let prompt = build_llm_prompt(text, cfg);
    call_gemini_raw(&prompt, cfg, false).await
}

async fn call_openai_compat_raw(
    base_url: &str,
    key: &str,
    model: &str,
    provider_label: &str,
    system_msg: &str,
    user_msg: &str,
    extra_headers: Option<&[(&str, &str)]>,
) -> Result<String> {
    let trimmed_key = key.trim();
    if trimmed_key.is_empty() {
        return Err(anyhow::anyhow!("{provider_label} API key is empty"));
    }
    let base = base_url.trim_end_matches('/');
    let url = format!("{}/chat/completions", base);

    let body = json!({
        "model": model,
        "temperature": 0.1,
        "messages": [
            { "role": "system", "content": system_msg },
            { "role": "user", "content": user_msg }
        ]
    });

    let mut req = http().post(&url).bearer_auth(trimmed_key).json(&body);
    if let Some(headers) = extra_headers {
        for (k, v) in headers {
            req = req.header(*k, *v);
        }
    }

    let resp = parse_json_response(req.send().await?).await?;

    let out = resp["choices"][0]["message"]["content"]
        .as_str()
        .unwrap_or("")
        .trim()
        .to_string();
    Ok(out)
}

async fn call_openai_raw(system_msg: &str, user_msg: &str, cfg: &AppConfig) -> Result<String> {
    call_openai_compat_raw(
        &cfg.api_keys.openai_base_url,
        &cfg.api_keys.openai_key,
        &cfg.api_keys.openai_model,
        "OpenAI",
        system_msg,
        user_msg,
        None,
    )
    .await
}

async fn translate_openai(text: &str, cfg: &AppConfig) -> Result<String> {
    let context = format_context_block();
    let system_msg = build_llm_instructions(&cfg.llm_prompt, &cfg.source_lang, &cfg.target_lang);
    let user_msg = format!("{context}Text to translate:\n{text}");
    call_openai_raw(&system_msg, &user_msg, cfg).await
}

async fn call_openrouter_raw(system_msg: &str, user_msg: &str, cfg: &AppConfig) -> Result<String> {
    let model = if cfg.api_keys.openrouter_model.trim().is_empty() {
        "openrouter/free"
    } else {
        cfg.api_keys.openrouter_model.trim()
    };
    call_openai_compat_raw(
        "https://openrouter.ai/api/v1",
        &cfg.api_keys.openrouter_key,
        model,
        "OpenRouter",
        system_msg,
        user_msg,
        Some(&[("X-Title", "LumaLens")]),
    )
    .await
}

async fn translate_openrouter(text: &str, cfg: &AppConfig) -> Result<String> {
    let context = format_context_block();
    let system_msg = build_llm_instructions(&cfg.llm_prompt, &cfg.source_lang, &cfg.target_lang);
    let user_msg = format!("{context}Text to translate:\n{text}");
    call_openrouter_raw(&system_msg, &user_msg, cfg).await
}

async fn call_groq_raw(system_msg: &str, user_msg: &str, cfg: &AppConfig) -> Result<String> {
    let model = if cfg.api_keys.groq_model.trim().is_empty() {
        "llama-3.1-8b-instant"
    } else {
        cfg.api_keys.groq_model.trim()
    };
    call_openai_compat_raw(
        "https://api.groq.com/openai/v1",
        &cfg.api_keys.groq_key,
        model,
        "Groq",
        system_msg,
        user_msg,
        None,
    )
    .await
}

async fn translate_groq(text: &str, cfg: &AppConfig) -> Result<String> {
    let context = format_context_block();
    let system_msg = build_llm_instructions(&cfg.llm_prompt, &cfg.source_lang, &cfg.target_lang);
    let user_msg = format!("{context}Text to translate:\n{text}");
    call_groq_raw(&system_msg, &user_msg, cfg).await
}

async fn translate_deepl(text: &str, cfg: &AppConfig) -> Result<String> {
    let key = cfg.api_keys.deepl_key.trim();
    if key.is_empty() {
        return Err(anyhow::anyhow!("DeepL API key is empty"));
    }
    let endpoint = if key.ends_with(":fx") {
        "https://api-free.deepl.com/v2/translate"
    } else {
        "https://api.deepl.com/v2/translate"
    };

    let dl_target = match cfg.target_lang.as_str() {
        "en" => "EN-US".to_string(),
        "zh" => "ZH".to_string(),
        other => other.to_uppercase(),
    };
    let mut body = json!({
        "text": [text],
        "target_lang": dl_target
    });
    if cfg.source_lang != "auto" && !cfg.source_lang.is_empty() {
        body["source_lang"] = json!(cfg.source_lang.to_uppercase());
    }

    let resp = parse_json_response(
        http()
            .post(endpoint)
            .header("Authorization", format!("DeepL-Auth-Key {}", key))
            .json(&body)
            .send()
            .await?,
    )
    .await?;

    let out = resp["translations"][0]["text"]
        .as_str()
        .unwrap_or("")
        .trim()
        .to_string();
    Ok(out)
}

async fn call_ollama_raw(prompt: &str, cfg: &AppConfig) -> Result<String> {
    let base = cfg.api_keys.ollama_url.trim_end_matches('/');
    let url = format!("{}/api/generate", base);

    let body = json!({
        "model": cfg.api_keys.ollama_model,
        "prompt": prompt,
        "stream": false
    });

    let resp = parse_json_response(http().post(&url).json(&body).send().await?).await?;
    let out = resp["response"].as_str().unwrap_or("").trim().to_string();
    Ok(out)
}

async fn translate_ollama(text: &str, cfg: &AppConfig) -> Result<String> {
    let prompt = build_llm_prompt(text, cfg);
    call_ollama_raw(&prompt, cfg).await
}
