use crate::config::AppConfig;
use anyhow::Result;
use parking_lot::Mutex;
use reqwest::Client;
use serde_json::json;
use std::collections::HashMap;
use std::sync::OnceLock;

static CACHE: OnceLock<Mutex<HashMap<String, String>>> = OnceLock::new();
static HTTP: OnceLock<Client> = OnceLock::new();

fn cache() -> &'static Mutex<HashMap<String, String>> {
    CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

pub fn clear_cache() {
    cache().lock().clear();
}

fn http() -> &'static Client {
    HTTP.get_or_init(|| {
        Client::builder()
            .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
            .timeout(std::time::Duration::from_secs(8))
            .build()
            .unwrap_or_else(|_| Client::new())
    })
}

async fn parse_json_response(resp: reqwest::Response) -> Result<serde_json::Value> {
    let status = resp.status();
    let body_text = resp.text().await.map_err(|e| anyhow::anyhow!("Network read error ({status}): {e}"))?;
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

    let model_tag = match cfg.translator_engine.as_str() {
        "gemini" => cfg.api_keys.gemini_model.as_str(),
        "openai" => cfg.api_keys.openai_model.as_str(),
        "ollama" => cfg.api_keys.ollama_model.as_str(),
        _ => "",
    };
    let cache_key = format!(
        "{}|{}|{}|{}|{}",
        cfg.translator_engine, model_tag, cfg.source_lang, cfg.target_lang, trimmed
    );

    if let Some(hit) = cache().lock().get(&cache_key).cloned() {
        return Ok(hit);
    }

    let translated = match cfg.translator_engine.as_str() {
        "google_cloud" => translate_google_cloud(trimmed, cfg).await?,
        "gemini" => translate_gemini(trimmed, cfg).await?,
        "openai" => translate_openai(trimmed, cfg).await?,
        "deepl" => translate_deepl(trimmed, cfg).await?,
        "ollama" => translate_ollama(trimmed, cfg).await?,
        _ => translate_google_free(trimmed, cfg).await?,
    };

    if !translated.is_empty() {
        let mut guard = cache().lock();
        if guard.len() > 2000 {
            guard.clear();
        }
        guard.insert(cache_key, translated.clone());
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

    let primary = http()
        .get(&url)
        .header("Accept", "application/json, text/plain, */*")
        .send()
        .await;

    if let Ok(resp) = primary {
        if let Ok(json_val) = parse_json_response(resp).await {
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

    // Backup public endpoint if primary returns 429/HTML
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

async fn translate_gemini(text: &str, cfg: &AppConfig) -> Result<String> {
    let key = cfg.api_keys.gemini_key.trim();
    if key.is_empty() {
        return Err(anyhow::anyhow!("Gemini API key is empty"));
    }
    let model = if cfg.api_keys.gemini_model.is_empty() {
        "gemini-2.5-flash"
    } else {
        &cfg.api_keys.gemini_model
    };
    let url = format!(
        "https://generativelanguage.googleapis.com/v1beta/models/{}:generateContent?key={}",
        model,
        urlencoding::encode(key)
    );

    let prompt = format!(
        "Translate the following video game text/subtitle from '{}' to '{}'. Keep gaming terms natural, concise, and return ONLY the translated text without quotes or explanations:\n\n{}",
        cfg.source_lang, cfg.target_lang, text
    );

    let body = json!({
        "contents": [{ "parts": [{ "text": prompt }] }],
        "generationConfig": { "temperature": 0.1 }
    });

    let resp = parse_json_response(http().post(&url).json(&body).send().await?).await?;
    let out = resp["candidates"][0]["content"]["parts"][0]["text"]
        .as_str()
        .unwrap_or("")
        .trim()
        .to_string();
    Ok(out)
}

async fn translate_openai(text: &str, cfg: &AppConfig) -> Result<String> {
    let key = cfg.api_keys.openai_key.trim();
    if key.is_empty() {
        return Err(anyhow::anyhow!("OpenAI API key is empty"));
    }
    let base = cfg.api_keys.openai_base_url.trim_end_matches('/');
    let url = format!("{}/chat/completions", base);

    let body = json!({
        "model": cfg.api_keys.openai_model,
        "temperature": 0.1,
        "messages": [
            {
                "role": "system",
                "content": format!("You are a real-time video game subtitle and HUD translator. Translate from '{}' to '{}'. Return ONLY the translation.", cfg.source_lang, cfg.target_lang)
            },
            { "role": "user", "content": text }
        ]
    });

    let resp = parse_json_response(
        http().post(&url).bearer_auth(key).json(&body).send().await?,
    )
    .await?;

    let out = resp["choices"][0]["message"]["content"]
        .as_str()
        .unwrap_or("")
        .trim()
        .to_string();
    Ok(out)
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

async fn translate_ollama(text: &str, cfg: &AppConfig) -> Result<String> {
    let base = cfg.api_keys.ollama_url.trim_end_matches('/');
    let url = format!("{}/api/generate", base);

    let prompt = format!(
        "Translate this video game text from {} to {}. Output ONLY the translation:\n{}",
        cfg.source_lang, cfg.target_lang, text
    );

    let body = json!({
        "model": cfg.api_keys.ollama_model,
        "prompt": prompt,
        "stream": false
    });

    let resp = parse_json_response(http().post(&url).json(&body).send().await?).await?;
    let out = resp["response"].as_str().unwrap_or("").trim().to_string();
    Ok(out)
}
