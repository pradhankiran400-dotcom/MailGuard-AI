from typing import List, Optional
from pydantic import BaseModel, Field


class EmailAnalysis(BaseModel):
    subject: str = Field(description="Clean email subject")
    sender: str = Field(description="Email sender")
    cleaned_body: str = Field(description="Readable email content without HTML or CSS")
    summary: str = Field(description="Short summary of the email")
    intent: str = Field(description="Main purpose of the email")
    key_information: List[str] = Field(description="Important information extracted from email")
    action_required: bool = Field(description="Whether the recipient needs to take action")
    urls: List[str] = Field(description="URLs found in the email")
    language: str = Field(description="Primary language of the email")
    risk_assessment: str = Field(
        description="Clear assessment of spam, phishing, or legitimacy risk based on content and signals"
    )
    recommended_next_steps: List[str] = Field(
        description="Concrete step-by-step actions the recipient should take next"
    )
    should_reply: bool = Field(
        description="Whether replying to this email is recommended (false for spam, phishing, or automated alerts)"
    )
    suggested_reply_subject: str = Field(
        description="Suggested reply email subject line, or empty string if should_reply is false"
    )
    suggested_reply_body: str = Field(
        description="Ready-to-send polite email reply draft, or empty string if should_reply is false"
    )


class AnalyzeEmailRequest(BaseModel):
    id: Optional[str] = None
    subject: str = ""
    sender: str = ""
    body: str = ""
    snippet: str = ""


class PasswordLoginRequest(BaseModel):
    email: str
    password: str


class SendEmailRequest(BaseModel):
    to: str
    subject: str = ""
    body: str = ""
    thread_id: Optional[str] = None
