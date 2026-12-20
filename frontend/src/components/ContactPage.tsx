import { useState } from "react";

interface ContactFormValues {
  name: string;
  email: string;
  subject: string;
  message: string;
}

interface ContactFormErrors {
  name?: string;
  email?: string;
  subject?: string;
  message?: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ContactPage() {
  const [values, setValues] = useState<ContactFormValues>({
    name: "",
    email: "",
    subject: "",
    message: "",
  });
  const [errors, setErrors] = useState<ContactFormErrors>({});
  const [submitted, setSubmitted] = useState(false);

  function validate(next: ContactFormValues): ContactFormErrors {
    const errs: ContactFormErrors = {};
    if (!next.name.trim()) {
      errs.name = "Please enter your name.";
    }
    if (!next.email.trim()) {
      errs.email = "Please enter your email address.";
    } else if (!EMAIL_REGEX.test(next.email.trim())) {
      errs.email = "Please enter a valid email address.";
    }
    if (!next.subject.trim()) {
      errs.subject = "Please enter a subject.";
    }
    if (!next.message.trim()) {
      errs.message = "Please enter a message.";
    } else if (next.message.trim().length < 10) {
      errs.message = "Message must be at least 10 characters.";
    }
    return errs;
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const errs = validate(values);
    setErrors(errs);

    if (Object.keys(errs).length > 0) {
      setSubmitted(false);
      return;
    }

    setSubmitted(true);
    setValues({ name: "", email: "", subject: "", message: "" });
  }

  return (
    <div className="page-shell">
      <div className="page-container contact-container">
        <div className="page-header-row">
          <div>
            <span className="page-eyebrow">CONTACT</span>
            <h1>Contact TokenIQ</h1>
            <p>
              Have questions about workload modeling, provider pricing metadata,
              or upcoming optimization features? Send a message using the form
              below.
            </p>
          </div>
        </div>

        <div className="contact-card">
          {submitted && (
            <div className="notice-banner success" role="status" aria-live="polite">
              Thank you for your message. Your inquiry has been recorded locally
              for this session.
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="contact-form">
            <div className="simple-grid-2">
              <div className="field-group">
                <label htmlFor="contact-name">Name</label>
                <input
                  id="contact-name"
                  type="text"
                  value={values.name}
                  onChange={(e) => {
                    setValues({ ...values, name: e.target.value });
                    if (errors.name) setErrors({ ...errors, name: undefined });
                  }}
                  placeholder="Your name"
                  aria-invalid={Boolean(errors.name)}
                  required
                />
                {errors.name && (
                  <span className="field-error">{errors.name}</span>
                )}
              </div>

              <div className="field-group">
                <label htmlFor="contact-email">Email</label>
                <input
                  id="contact-email"
                  type="email"
                  value={values.email}
                  onChange={(e) => {
                    setValues({ ...values, email: e.target.value });
                    if (errors.email) setErrors({ ...errors, email: undefined });
                  }}
                  placeholder="you@company.com"
                  aria-invalid={Boolean(errors.email)}
                  required
                />
                {errors.email && (
                  <span className="field-error">{errors.email}</span>
                )}
              </div>
            </div>

            <div className="field-group">
              <label htmlFor="contact-subject">Subject</label>
              <input
                id="contact-subject"
                type="text"
                value={values.subject}
                onChange={(e) => {
                  setValues({ ...values, subject: e.target.value });
                  if (errors.subject)
                    setErrors({ ...errors, subject: undefined });
                }}
                placeholder="How can we help?"
                aria-invalid={Boolean(errors.subject)}
                required
              />
              {errors.subject && (
                <span className="field-error">{errors.subject}</span>
              )}
            </div>

            <div className="field-group">
              <label htmlFor="contact-message">Message</label>
              <textarea
                id="contact-message"
                rows={5}
                value={values.message}
                onChange={(e) => {
                  setValues({ ...values, message: e.target.value });
                  if (errors.message)
                    setErrors({ ...errors, message: undefined });
                }}
                placeholder="Share details about your LLM workloads or question..."
                aria-invalid={Boolean(errors.message)}
                required
              />
              {errors.message && (
                <span className="field-error">{errors.message}</span>
              )}
            </div>

            <div className="contact-submit-row">
              <button type="submit" className="btn-electric">
                Send Message
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
